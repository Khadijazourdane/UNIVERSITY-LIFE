import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { test } from 'node:test';

import { createApp } from '../src/app.js';
import { AuthError } from '../src/middleware/error-handler.js';

// Faux service d'authentification : « admin », « prof » ou « etu ».
const authService = {
  async me(token) {
    if (token === 'admin') return { user: { id_utilisateur: 1, role: 'admin' } };
    if (token === 'prof') return { user: { id_utilisateur: 7, role: 'professeur' } };
    if (token === 'etu') return { user: { id_utilisateur: 9, role: 'etudiant' } };
    throw new AuthError('SESSION_INVALID');
  },
};

function createFakeRepository(overrides = {}) {
  return {
    async getFilieres() { return [{ id: 1, name: 'Informatique', description: '' }]; },
    async createFiliere(data) { return { id: 2, ...data }; },
    async deleteFiliere() { return true; },
    async createAffectation() { return { id: 1 }; },
    ...overrides,
  };
}

async function start(t, repository) {
  const server = createApp({
    authService,
    adminRepository: repository,
    trustProxyIp: '127.0.0.1',
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const { port } = server.address();

  // node:http et non fetch : voir teacher.http.test.js.
  return (path, { method = 'GET', token = 'admin', body } = {}) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);

    return new Promise((resolve, reject) => {
      const request = httpRequest({
        host: '127.0.0.1', port, path, method, agent: false,
        headers: {
          'X-Forwarded-Proto': 'https',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(payload === undefined ? {} : {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
          }),
        },
      }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({
            status: response.statusCode,
            json: async () => JSON.parse(text),
          });
        });
      });
      request.on('error', reject);
      request.end(payload);
    });
  };
}

test('sans session, /api/admin répond 401', async (t) => {
  const call = await start(t, createFakeRepository());
  assert.equal((await call('/api/admin/filieres', { token: null })).status, 401);
});

test('un étudiant ou un professeur ne peut pas utiliser /api/admin (403)', async (t) => {
  const call = await start(t, createFakeRepository());
  assert.equal((await call('/api/admin/filieres', { token: 'etu' })).status, 403);
  assert.equal((await call('/api/admin/filieres', { token: 'prof' })).status, 403);
});

test('GET /filieres renvoie la liste pour un administrateur', async (t) => {
  const call = await start(t, createFakeRepository());
  const response = await call('/api/admin/filieres');
  assert.equal(response.status, 200);
  assert.equal((await response.json())[0].name, 'Informatique');
});

test('POST /filieres : 201 si valide, 400 si le nom est vide', async (t) => {
  const call = await start(t, createFakeRepository());

  const created = await call('/api/admin/filieres', {
    method: 'POST', body: { name: 'Réseaux', description: '' },
  });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).name, 'Réseaux');

  const invalid = await call('/api/admin/filieres', {
    method: 'POST', body: { name: ' ' },
  });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).code, 'INVALID_FILIERE');
});

test('DELETE : 204, 400 si l’identifiant est invalide, 409 si l’élément est utilisé', async (t) => {
  const used = createFakeRepository({
    async deleteFiliere() { throw new Error('IN_USE'); },
  });
  const call = await start(t, used);

  assert.equal((await call('/api/admin/filieres/abc', { method: 'DELETE' })).status, 400);
  assert.equal((await call('/api/admin/filieres/1', { method: 'DELETE' })).status, 409);
});

test('affectation sans groupId : 400', async (t) => {
  const call = await start(t, createFakeRepository());
  const response = await call('/api/admin/affectations', {
    method: 'POST', body: { teacherId: '1', moduleId: '1' },
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 'INVALID_ASSIGNMENT');
});
