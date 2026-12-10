import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { request } from 'node:http';
import { test } from 'node:test';

import { createApp } from '../src/app.js';
import { loadAuthConfig, loadRecoveryConfig } from '../src/config/env.js';
import { AuthError } from '../src/middleware/error-handler.js';
import { createBrevoPasswordRecoveryMailer } from '../src/modules/auth/password-recovery.mailer.js';
import { loadPrivateCourseStorage } from '../src/modules/files/private-course-storage.js';
import { SESSION_COOKIE } from '../src/modules/auth/auth.transport.js';
import worker from '../../deploy/gateway/worker.mjs';

const origin = 'https://university-life.example';
const token = randomBytes(32).toString('hex');

test('Render exige une origine HTTPS autorisée et un secret de passerelle', () => {
  assert.throws(() => loadAuthConfig({ RENDER: 'true', PUBLIC_APP_ORIGIN: origin }));
  assert.throws(() => loadAuthConfig({
    RENDER: 'true', PUBLIC_APP_ORIGIN: origin, DEPLOYMENT_GATEWAY_TOKEN: token,
    AUTH_WEB_ORIGINS: origin, TRUST_PROXY_IP: '127.0.0.1',
  }));
  assert.deepEqual(loadAuthConfig({
    RENDER: 'true', PUBLIC_APP_ORIGIN: origin, DEPLOYMENT_GATEWAY_TOKEN: token, AUTH_WEB_ORIGINS: origin,
  }).gateway, { origin, token });
});

test('la passerelle préserve le cookie Web et refuse les en-têtes de proxy non authentifiés', async (t) => {
  const server = createApp({
    gateway: { origin, token }, webOrigins: [origin],
    authService: { async login() {
      return { user: { id_utilisateur: 1, role: 'etudiant' }, expiresAt: Date.now() + 5000, token: 'session-fixture' };
    } },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${server.address().port}`;
  const login = (headers) => fetch(`${base}/api/auth/login`, {
    method: 'POST', body: '{}',
    headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Session-Transport': 'cookie', ...headers },
  });
  assert.equal((await fetch(`${base}/health`)).status, 200);
  assert.equal((await login({ 'X-Forwarded-Proto': 'https' })).status, 403);
  assert.equal((await login({ 'X-UL-Gateway': token, 'X-UL-Client-IP': '127.0.0.1, spoof' })).status, 403);
  const response = await login({ 'X-UL-Gateway': token, 'X-UL-Client-IP': '192.0.2.10', 'X-Forwarded-Proto': 'http' });
  assert.equal(response.status, 200);
  const cookie = response.headers.get('Set-Cookie');
  assert.match(cookie, /^__Host-ul_session=[^;]+;/);
  for (const setting of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) assert.ok(cookie.includes(setting));
  assert.doesNotMatch(cookie, /Domain=/i);
  assert.ok(!Object.hasOwn(await response.json(), 'accessToken'));
});

test('le Worker conserve une origine commune et transmet les identifiants uniquement à Express', async (t) => {
  const env = { RENDER_ORIGIN: 'https://fixture.onrender.com', FIREBASE_HOSTING_ORIGIN: 'https://fixture.web.app',
    GATEWAY_TOKEN: token };
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, headers: options.headers, redirect: options.redirect });
    return new Response('fixture', { headers: { 'Set-Cookie': 'fixture=yes' } });
  });
  const req = (path) => new Request(`${origin}${path}`, {
    headers: { 'CF-Connecting-IP': '192.0.2.10', Cookie: 'session=fixture',
      Authorization: 'Bearer fixture', 'X-UL-Gateway': 'spoof' },
  });
  const asset = await worker.fetch(req('/firebase-messaging-sw.js'), env);
  assert.equal(calls[0].url.href, 'https://fixture.web.app/firebase-messaging-sw.js');
  for (const key of ['Cookie', 'Authorization', 'X-UL-Gateway']) assert.ok(!calls[0].headers.has(key));
  assert.ok(!asset.headers.has('Set-Cookie'));
  const api = await worker.fetch(req('/api/auth/me'), env);
  assert.equal(calls[1].url.href, 'https://fixture.onrender.com/api/auth/me');
  assert.equal(calls[1].redirect, 'manual');
  assert.equal(calls[1].headers.get('X-UL-Gateway'), token);
  assert.equal(calls[1].headers.get('Cookie'), 'session=fixture');
  assert.equal(api.headers.get('Cache-Control'), 'no-store');
  assert.ok(api.headers.has('Set-Cookie'));
  for (const path of ['/health', '/api/push/installations', '/api/push/installations-extra/id']) {
    assert.equal((await worker.fetch(req(path), env)).headers.get('Cache-Control'), 'no-store');
  }
});

test('la passerelle conserve la révision Push forte pour le Web et Android', async (t) => {
  const installationId = '887512dd-4a84-45d5-9470-db7989bc049b';
  const path = '/api/push/installations/' + installationId;
  const backendOrigin = 'https://fixture.alwaysdata.net';
  const env = { BACKEND_ORIGIN: backendOrigin, GATEWAY_TOKEN: token };
  const webSession = 'fixture-web-session';
  const androidSession = 'fixture-android-session';
  const isSessionActive = (session) => [webSession, androidSession].includes(session);
  const initialRevision = '"' + 'a'.repeat(43) + '"';
  let revision = initialRevision;
  let writes = 0;
  const server = createApp({
    gateway: { origin, token }, webOrigins: [origin],
    authService: {
      async me(session) {
        if (!isSessionActive(session)) throw new AuthError('SESSION_INVALID');
        return { user: { id_utilisateur: 1 } };
      },
      isSessionActive,
    },
    pushRepository: {
      async find() {
        return { installationId, platform: 'web', active: true, revision };
      },
      async register(update) {
        update.ensureActive();
        if (update.expectedRevision !== revision) throw new AuthError('PUSH_REVISION_CONFLICT');
        assert.equal(update.userId, 1);
        assert.equal(update.installationId, installationId);
        assert.equal(update.fcmToken, 'fixture-fcm:' + update.platform);
        revision = '"' + String(++writes).padStart(43, '0') + '"';
        return { installationId, platform: update.platform, active: true, revision };
      },
    },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));

  t.mock.method(globalThis, 'fetch', async (target, options) => {
    assert.equal(target.origin, backendOrigin);
    assert.equal(target.pathname, path);
    assert.equal(options.headers.get('X-UL-Gateway'), token);
    const body = options.body ? await new Response(options.body).text() : undefined;
    return new Promise((resolve, reject) => {
      const upstream = request({
        host: '127.0.0.1', port: server.address().port, path,
        method: options.method, headers: Object.fromEntries(options.headers),
      }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('error', reject);
        response.on('end', () => resolve(new Response(Buffer.concat(chunks), {
          status: response.statusCode, headers: response.headers,
        })));
      });
      upstream.on('error', reject);
      upstream.end(body);
    });
  });

  const web = { Cookie: SESSION_COOKIE + '=' + webSession, Origin: origin, 'X-Session-Transport': 'cookie' };
  const android = { Authorization: 'Bearer ' + androidSession, 'X-Session-Transport': 'bearer' };
  const send = (method, headers, body) => worker.fetch(new Request(origin + path, {
    method, headers: { 'CF-Connecting-IP': '192.0.2.10', ...headers }, body,
  }), env);
  const put = (headers, platform, expectedRevision) => send('PUT', {
    ...headers, 'If-Match': expectedRevision, 'Content-Type': 'application/json',
  }, JSON.stringify({ platform, fcmToken: 'fixture-fcm:' + platform }));

  const initial = await send('GET', web);
  assert.equal(initial.status, 200);
  const [cache, transform] = initial.headers.get('Cache-Control').split(', ');
  assert.equal(cache, 'no-store');
  // Simulate an intermediary weakening validators when it may transform a response.
  const browserRevision = transform === 'no-transform' ? initial.headers.get('ETag') : 'W/' + initial.headers.get('ETag');
  const updated = await put(web, 'web', browserRevision);
  assert.equal(updated.status, 200);
  assert.equal(browserRevision, initialRevision);
  assert.equal(updated.headers.get('Cache-Control'), 'no-store, no-transform');
  assert.equal(updated.headers.get('ETag'), revision);
  assert.deepEqual(await updated.json(), { installationId, platform: 'web', active: true });

  const stale = await put(web, 'web', browserRevision);
  assert.equal(stale.status, 412);
  assert.equal((await stale.json()).error.code, 'PUSH_REVISION_CONFLICT');
  assert.equal((await send('GET', {})).status, 401);
  assert.equal((await put({ ...web, Origin: 'https://other.example' }, 'web', revision)).status, 403);

  const current = await send('GET', android);
  assert.equal(current.status, 200);
  assert.equal(current.headers.get('ETag'), revision);
  const native = await put(android, 'android', current.headers.get('ETag'));
  assert.equal(native.status, 200);
  assert.equal(native.headers.get('ETag'), revision);
  assert.deepEqual(await native.json(), { installationId, platform: 'android', active: true });
  assert.equal(writes, 2);
});

test('les assets locaux gardent le service worker sur la même origine que l’API', async (t) => {
  const env = {
    RENDER_ORIGIN: 'https://fixture.onrender.com',
    GATEWAY_TOKEN: token,
    ASSETS: { async fetch(request) {
      assert.equal(request.url, `${origin}/firebase-messaging-sw.js`);
      for (const key of ['Cookie', 'Authorization', 'X-UL-Gateway']) assert.ok(!request.headers.has(key));
      return new Response('script');
    } },
  };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.href, 'https://fixture.onrender.com/api/auth/me');
    assert.equal(options.headers.get('Cookie'), 'session=fixture');
    assert.equal(options.headers.get('X-UL-Gateway'), token);
    return new Response(null, { status: 401 });
  });
  const get = (path) => worker.fetch(new Request(`${origin}${path}`, { headers: {
    'CF-Connecting-IP': '192.0.2.10', Cookie: 'session=fixture', Authorization: 'Bearer fixture',
  } }), env);
  assert.equal(await (await get('/firebase-messaging-sw.js')).text(), 'script');
  assert.equal((await get('/api/auth/me')).status, 401);
});

test('la passerelle accepte les origines HTTPS alwaysdata et Quick Tunnel', async (t) => {
  const upstreams = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.get('X-UL-Gateway'), token);
    assert.equal(options.redirect, 'manual');
    upstreams.push(url.href);
    return new Response(null, { status: 401 });
  });
  const get = (backendOrigin) => worker.fetch(new Request(`${origin}/api/auth/me`, {
    headers: { 'CF-Connecting-IP': '192.0.2.10' },
  }), {
    GATEWAY_TOKEN: token, BACKEND_ORIGIN: backendOrigin, RENDER_ORIGIN: 'https://fixture.onrender.com',
  });
  for (const target of ['https://fixture.alwaysdata.net', 'https://fixture.trycloudflare.com']) {
    assert.equal((await get(target)).status, 401);
  }
  for (const target of ['https://fixture.trycloudflare.com.example', 'http://fixture.alwaysdata.net',
    'https://fixture.alwaysdata.net/redirect', 'https://fixture.alwaysdata.net:8443',
    'https://user@fixture.trycloudflare.com']) {
    assert.equal((await get(target)).status, 503);
  }
  assert.deepEqual(upstreams, [
    'https://fixture.alwaysdata.net/api/auth/me', 'https://fixture.trycloudflare.com/api/auth/me',
  ]);
});

test('le mail de récupération Brevo utilise HTTPS et traite un refus sans exposer sa réponse', async () => {
  const from = 'fixture@example.test';
  const to = 'recipient@example.test';
  const url = `${origin}/#/reset-password?token=fixture`;
  const config = loadRecoveryConfig({
    AUTH_RECOVERY_WEB_ORIGIN: origin, AUTH_RECOVERY_MAIL_TRANSPORT: 'brevo',
    AUTH_BREVO_FROM: from, AUTH_BREVO_API_KEY: 'fixture',
  });
  const mailer = createBrevoPasswordRecoveryMailer({ ...config.brevo, send: async (target, request) => {
    assert.equal(target, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(request.redirect, 'error');
    const body = JSON.parse(request.body);
    assert.equal(body.sender.email, from);
    assert.deepEqual(body.to, [{ email: to }]);
    assert.ok(body.textContent.includes(url));
    return new Response('{}', { status: 201 });
  } });
  await mailer.sendPasswordRecovery({ to, url });
  const refused = createBrevoPasswordRecoveryMailer({
    ...config.brevo, send: async () => new Response('contenu du fournisseur', { status: 403 }),
  });
  await assert.rejects(refused.sendPasswordRecovery({ to, url }), { message: 'Message de récupération refusé.' });
});

test('le téléchargement PDF distant passe par l’autorisation du groupe et reste privé', async (t) => {
  const storage = loadPrivateCourseStorage({
    SUPABASE_STORAGE_URL: 'https://fixture.supabase.co',
    SUPABASE_STORAGE_BUCKET: 'cours', SUPABASE_STORAGE_SERVICE_ROLE: 'fixture',
  }, async (target, options) => {
    assert.equal(target, 'https://fixture.supabase.co/storage/v1/object/authenticated/cours/sample.pdf');
    assert.equal(options.headers.Authorization, 'Bearer fixture');
    assert.equal(options.redirect, 'error');
    return new Response('%PDF-fixture');
  });
  const server = createApp({
    courseStorage: storage,
    trustProxyIp: '127.0.0.1',
    authService: { async me(value) { return { user: { id_utilisateur: Number(value), role: 'etudiant' } }; } },
    studentRepository: { async getCoursePdf(id) { return id === 2 ? 'uploads/courses/sample.pdf' : null; } },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const call = (userId) => fetch(`http://127.0.0.1:${server.address().port}/api/student/courses/3/pdf`, {
    headers: { Cookie: `${SESSION_COOKIE}=${userId}`, 'X-Forwarded-Proto': 'https' },
  });
  assert.equal((await call(1)).status, 404);
  const pdf = await call(2);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(await pdf.text(), '%PDF-fixture');
});
