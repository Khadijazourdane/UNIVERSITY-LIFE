import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { after, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

import { fixtureAccounts, isLocalPostgres, TEST_DATABASE, TEST_ROLE } from './auth-fixture.js';
import { createApp } from '../src/app.js';
import { loadPostgresConfig } from '../src/config/env.js';
import { createPool } from '../src/db/pool.js';
import { createArgon2PasswordService } from '../src/modules/auth/auth.password.js';
import { createPostgresAuthRepository } from '../src/modules/auth/auth.repository.js';
import { createAuthService } from '../src/modules/auth/auth.service.js';
import { createSessionStore } from '../src/modules/auth/auth.session-store.js';
import { createPushRepository } from '../src/modules/push/push.repository.js';
import { createPushSender } from '../src/modules/push/push.sender.js';

const config = loadPostgresConfig();
if (!isLocalPostgres(config) || config.database !== TEST_DATABASE || config.user !== TEST_ROLE) {
  throw new Error('Ces tests utilisent uniquement la fixture Auth PostgreSQL isolée.');
}
const [student, teacher, admin] = fixtureAccounts(process.env);
const pool = createPool(config);
const pushRepository = createPushRepository(pool, randomBytes(32));
const authService = createAuthService({
  repository: createPostgresAuthRepository(pool), sessions: createSessionStore(),
  passwords: await createArgon2PasswordService(),
});
after(() => pool.end());
const webOrigin = 'https://fixture.example';
const token = () => randomBytes(24).toString('base64url');
const path = (id) => `/api/push/installations/${id}`;

async function start(t, repository = pushRepository) {
  const app = createApp({ authService, pushRepository: repository, webOrigins: [webOrigin], trustProxyIp: '127.0.0.1' });
  const server = createServer(app).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const send = (method, pathName, { body, headers, web = false, bearer } = {}) =>
    new Promise((resolve, reject) => {
      const req = request({
        host: '127.0.0.1', port: server.address().port, method, path: pathName,
        headers: {
          'X-Forwarded-Proto': 'https',
          ...(web ? { Origin: webOrigin } : {}),
          'X-Session-Transport': web ? 'cookie' : 'bearer',
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
      }, async (res) => {
        try {
          let raw = '';
          for await (const chunk of res) raw += chunk;
          resolve({ status: res.statusCode, headers: res.headers, data: raw ? JSON.parse(raw) : null });
        } catch (error) {
          reject(error);
        }
      });
      req.on('error', reject);
      req.end(body && JSON.stringify(body));
    });
  const login = async (account, options = {}) => {
    const { pushInstallation, web } = options;
    const response = await send('POST', '/api/auth/login', {
      web,
      body: { email: account.email, password: account.password, ...(pushInstallation ? { pushInstallation } : {}) },
    });
    assert.equal(response.status, 200);
    return response;
  };
  const put = (id, bearer, fcmToken, revision) => send('PUT', path(id), {
    bearer, headers: revision ? { 'If-Match': revision } : undefined,
    body: { platform: 'android', fcmToken },
  });
  return { send, login, put };
}

test('enregistrement authentifié, actualisation, isolation et déconnexion', async (t) => {
  await pushRepository.verifySchema();
  const { send, login, put } = await start(t);
  const first = randomUUID();
  const second = randomUUID();
  assert.equal((await send('GET', path(first))).status, 401);
  const a = (await login(student)).data.accessToken;
  const b = (await login(teacher)).data.accessToken;

  const original = token();
  const created = await put(first, a, original);
  assert.equal(created.status, 200);
  assert.deepEqual(created.data, { installationId: first, platform: 'android', active: true });
  assert.ok(created.headers.etag);
  assert.equal((await put(second, b, original)).status, 409);
  assert.equal((await put(second, a, token())).status, 200);
  assert.equal((await send('GET', path(first), { bearer: b })).status, 404);
  assert.equal((await put(first, b, token(), created.headers.etag)).status, 409);
  assert.equal((await send('DELETE', path(first), { bearer: b })).status, 204);
  assert.equal((await send('GET', path(first), { bearer: a })).data.active, true);

  const refreshed = await put(first, a, token(), created.headers.etag);
  assert.equal(refreshed.status, 200);
  assert.notEqual(refreshed.headers.etag, created.headers.etag);
  assert.equal((await put(first, a, token(), created.headers.etag)).status, 412);
  const bad = await send('PUT', path(first), {
    bearer: a, headers: { 'If-Match': refreshed.headers.etag },
    body: { platform: 'android', fcmToken: token(), id_utilisateur: teacher.id },
  });
  assert.equal(bad.status, 400);

  const logout = await send('POST', '/api/auth/logout', { bearer: a, body: { installationId: first } });
  assert.equal(logout.status, 204);
  assert.notEqual(logout.headers.etag, refreshed.headers.etag);
  assert.equal((await put(first, a, token(), refreshed.headers.etag)).status, 401);
  assert.equal((await pushRepository.find(student.id, first)).active, false);
  assert.equal((await pushRepository.find(student.id, second)).active, true);
  await pushRepository.deactivate(student.id, second);
});

test('réassociation uniquement au login, avec concurrence et anciennes sessions', async (t) => {
  const { send, login, put } = await start(t);
  const old = (await login(student)).data.accessToken;
  const id = randomUUID();
  const first = await put(id, old, token());
  const attempts = await Promise.all([
    login(teacher, { pushInstallation: { installationId: id, revision: first.headers.etag } }),
    login(admin, { pushInstallation: { installationId: id, revision: first.headers.etag } }),
  ]);
  const wins = attempts.filter((attempt) => typeof attempt.data.pushInstallationRevision === 'string');
  assert.equal(wins.length, 1);
  const winner = wins[0].data;
  const registered = await put(id, winner.accessToken, token(), winner.pushInstallationRevision);
  assert.equal(registered.status, 200);
  assert.equal((await put(id, old, token(), registered.headers.etag)).status, 409);
  assert.equal((await send('POST', '/api/auth/logout', { bearer: old, body: { installationId: id } })).status, 204);
  assert.equal((await send('GET', path(id), { bearer: winner.accessToken })).data.active, true);
  await pushRepository.deactivate(winner.user.id_utilisateur, id);
});

test('création et renouvellement concurrents, puis une écriture suspendue pendant logout', async (t) => {
  const { login, put, send } = await start(t);
  const access = (await login(student)).data.accessToken;
  const reusedToken = token();
  const candidates = [randomUUID(), randomUUID()];
  const reused = await Promise.all(candidates.map((candidate) => put(candidate, access, reusedToken)));
  assert.deepEqual(reused.map(({ status }) => status).sort(), [200, 409]);
  await pushRepository.deactivate(student.id, candidates[reused.findIndex(({ status }) => status === 200)]);

  const id = randomUUID();
  const creations = await Promise.all([put(id, access, token()), put(id, access, token())]);
  assert.deepEqual(creations.map(({ status }) => status).sort(), [200, 412]);
  const revision = creations.find(({ status }) => status === 200).headers.etag;
  const updates = await Promise.all([put(id, access, token(), revision), put(id, access, token(), revision)]);
  assert.deepEqual(updates.map(({ status }) => status).sort(), [200, 412]);
  const latest = updates.find(({ status }) => status === 200).headers.etag;

  const guard = await pool.connect();
  let pendingPut;
  let pendingLogout;
  try {
    await guard.query('BEGIN');
    await guard.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [id]);
    pendingPut = put(id, access, token(), latest);
    pendingLogout = send('POST', '/api/auth/logout', { bearer: access, body: { installationId: id } });
    for (let attempt = 0; attempt < 100 && authService.isSessionActive(access); attempt++) await delay(15);
    assert.equal(authService.isSessionActive(access), false);
  } finally {
    await guard.query('ROLLBACK');
    guard.release();
    await Promise.allSettled([pendingPut, pendingLogout]);
  }
  assert.equal((await pendingPut).status, 401);
  assert.equal((await pendingLogout).status, 204);
  assert.equal((await pushRepository.find(student.id, id)).active, false);
});

test('jeton invalidé, erreur fournisseur, réponse périmée et contenu générique', async (t) => {
  const { login, put } = await start(t);
  const access = (await login(student)).data.accessToken;
  const id = randomUUID();
  const oldToken = token();
  const created = await put(id, access, oldToken);
  const sender = createPushSender({
    repository: pushRepository,
    messaging: { async sendEach(messages) {
      assert.equal(messages.length, 1);
      assert.equal(messages[0].token === oldToken, true);
      assert.deepEqual(messages[0].notification, { title: 'University Life', body: 'Vous avez une nouvelle notification.' });
      assert.equal(Object.hasOwn(messages[0], 'data'), false);
      assert.equal((await put(id, access, token(), created.headers.etag)).status, 200);
      return { responses: [{ success: false, error: { code: 'messaging/registration-token-not-registered' } }] };
    } },
  });
  assert.equal((await sender.sendToUser(student.id)).invalid, 1);
  assert.equal((await pushRepository.find(student.id, id)).active, true);

  const accepted = createPushSender({
    repository: pushRepository,
    messaging: { async sendEach() { return { responses: [{ success: true }] }; } },
  });
  assert.deepEqual(await accepted.sendToUser(student.id), {
    status: 'completed', sent: 1, invalid: 0, failed: 0,
  });

  const unavailable = createPushSender({
    repository: pushRepository, messaging: { async sendEach() { throw new Error('Panne fournisseur fictive'); } },
  });
  assert.equal((await unavailable.sendToUser(student.id)).status, 'unavailable');
  assert.equal((await pushRepository.find(student.id, id)).active, true);

  const rejects = createPushSender({
    repository: pushRepository,
    messaging: { async sendEach() {
      return { responses: [{ success: false, error: { code: 'messaging/invalid-registration-token' } }] };
    } },
  });
  assert.equal((await rejects.sendToUser(student.id)).invalid, 1);
  assert.equal((await pushRepository.find(student.id, id)).active, false);
});

test('transport Web, permission d’origine et push optionnel', async (t) => {
  const { send, login } = await start(t);
  const id = randomUUID();
  const web = await login(teacher, { web: true });
  const [cookie] = web.headers['set-cookie'][0].split(';');
  const allowed = await send('PUT', path(id), {
    web: true, headers: { Cookie: cookie }, body: { platform: 'web', fcmToken: token() },
  });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers['access-control-expose-headers'], 'ETag');
  assert.equal((await send('DELETE', path(id), {
    web: true, headers: { Cookie: cookie, Origin: 'https://wrong.example' },
  })).status, 403);
  await pushRepository.deactivate(teacher.id, id);
  const disabled = await start(t, null);
  const ordinary = (await disabled.login(student)).data.accessToken;
  assert.equal((await disabled.put(randomUUID(), ordinary, token())).status, 503);
  assert.equal((await createPushSender({}).sendToUser(student.id)).status, 'disabled');
});
