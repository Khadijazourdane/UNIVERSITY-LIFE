import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';

import { createApp } from '../src/app.js';
import { AuthError } from '../src/middleware/error-handler.js';
import { SESSION_COOKIE } from '../src/modules/auth/auth.transport.js';

const webOrigin = 'https://application.example.test';
const publicOrigin = 'https://public.example.test';
const cookie = `${SESSION_COOKIE}=fixture-admin`;
const path = '/api/admin/filieres';

async function start(t) {
  const server = createApp({
    trustProxyIp: '127.0.0.1',
    webOrigins: [webOrigin],
    corsOrigins: [publicOrigin],
    authService: {
      async me(token) {
        if (token !== 'fixture-admin') throw new AuthError('SESSION_INVALID');
        return { user: { id_utilisateur: 1, role: 'admin' } };
      },
    },
    adminRepository: {
      async getFilieres() { return []; },
      async createFiliere(values) { return { id: 42, ...values }; },
      async deleteFiliere() { return true; },
    },
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  return (url, options = {}) => fetch(
    `http://127.0.0.1:${server.address().port}${url}`,
    {
      ...options,
      headers: { 'X-Forwarded-Proto': 'https', ...options.headers },
    },
  );
}

test('le cookie Auth ouvre la lecture métier et un 401 reste lisible en CORS', async (t) => {
  const request = await start(t);
  const ok = await request(path, {
    headers: { Origin: webOrigin, Cookie: cookie },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), webOrigin);
  assert.equal(ok.headers.get('access-control-allow-credentials'), 'true');
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await ok.json(), []);

  const expired = await request(path, { headers: { Origin: webOrigin } });
  assert.equal(expired.status, 401);
  assert.equal(expired.headers.get('access-control-allow-origin'), webOrigin);
  assert.equal((await expired.json()).error.code, 'SESSION_INVALID');
});

test('les écritures cookie exigent le contexte et l’origine Web configurés', async (t) => {
  const request = await start(t);
  const post = (headers) => request(path, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ name: 'Filière temporaire' }),
  });
  const missing = await post({ Origin: webOrigin });
  assert.equal(missing.status, 400);
  assert.equal((await missing.json()).error.code, 'INVALID_SESSION_TRANSPORT');

  const other = await post({ Origin: publicOrigin, 'X-Session-Transport': 'cookie' });
  assert.equal(other.status, 403);
  assert.equal(other.headers.get('access-control-allow-origin'), null);
  assert.equal((await other.json()).error.code, 'ORIGIN_FORBIDDEN');

  const headers = { Origin: webOrigin, 'X-Session-Transport': 'cookie' };
  const created = await post(headers);
  assert.equal(created.status, 201);
  assert.equal((await created.json()).id, 42);

  const deleted = await request(`${path}/42`, {
    method: 'DELETE',
    headers: { ...headers, Cookie: cookie },
  });
  assert.equal(deleted.status, 204);
  assert.equal(await deleted.text(), '');
});

test('le prévol métier et la lecture étudiante distinguent les listes d’origines', async (t) => {
  const request = await start(t);
  for (const prefix of ['/api/admin/filieres', '/api/teacher/courses']) {
    const response = await request(prefix, { method: 'OPTIONS', headers: {
      Origin: webOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,x-session-transport',
    } });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), webOrigin);
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
    assert.match(response.headers.get('access-control-allow-headers'), /x-session-transport/i);
  }
  for (const origin of [webOrigin, publicOrigin]) {
    const response = await request('/api/student/grades', {
      headers: { Origin: origin },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(response.headers.get('access-control-allow-credentials'),
      origin === webOrigin ? 'true' : null);
    await response.json();
  }
});
