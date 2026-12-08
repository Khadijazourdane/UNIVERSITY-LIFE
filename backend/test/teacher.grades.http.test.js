import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { test } from 'node:test';

import { createApp } from '../src/app.js';
import { AuthError } from '../src/middleware/error-handler.js';

const authService = {
  async me(token) {
    if (token === 'prof') return { user: { id_utilisateur: 7, role: 'professeur' } };
    throw new AuthError('SESSION_INVALID');
  },
};

function createRepository(overrides = {}) {
  const calls = { saveGrades: [], publishGrades: [] };
  return {
    calls,
    async findTeacherId(userId) { return userId === 7 ? 3 : null; },
    async saveGrades(...args) { calls.saveGrades.push(args); },
    async publishGrades(...args) { calls.publishGrades.push(args); return 2; },
    ...overrides,
  };
}

async function start(t, repository) {
  const server = createApp({
    authService,
    teacherRepository: repository,
    trustProxyIp: '127.0.0.1',
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const { port } = server.address();

  return (path, json) => new Promise((resolve, reject) => {
    const payload = json === undefined ? null : Buffer.from(JSON.stringify(json));
    const request = httpRequest({
      host: '127.0.0.1', port, path, method: 'POST', agent: false,
      headers: {
        'X-Forwarded-Proto': 'https',
        Authorization: 'Bearer prof',
        ...(payload
          ? { 'Content-Type': 'application/json', 'Content-Length': payload.length }
          : {}),
      },
    }, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => resolve({
        status: response.statusCode,
        body: text ? JSON.parse(text) : null,
      }));
    });
    request.on('error', reject);
    request.end(payload);
  });
}

test('notes : value null (effacer un brouillon) est accepté et transmis', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);
  const grades = [
    { studentId: 4, type: 'tp', value: null },
    { studentId: 5, type: 'ds', value: 12.5 },
  ];
  const response = await call('/api/teacher/modules/1/grades', { grades });

  assert.equal(response.status, 200);
  assert.deepEqual(repository.calls.saveGrades[0], [3, 1, grades]);
});

test('notes : valeur absente, texte ou type inconnu = 400 sans écriture', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);

  for (const grade of [
    { studentId: 4, type: 'ds' },
    { studentId: 4, type: 'ds', value: '12' },
    { studentId: 4, type: 'quiz', value: 12 },
    { studentId: 4, type: 'ds', value: 21 },
  ]) {
    const response = await call('/api/teacher/modules/1/grades', { grades: [grade] });
    assert.equal(response.status, 400);
  }
  assert.equal(repository.calls.saveGrades.length, 0);
});

test('publication : le type choisi est transmis au dépôt', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);
  const response = await call('/api/teacher/modules/1/grades/publish', { type: 'tp' });

  assert.equal(response.status, 200);
  assert.equal(response.body.published, 2);
  assert.deepEqual(repository.calls.publishGrades[0], [3, 1, 'tp']);
});

test('publication sans type : tout le module (comportement historique)', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);
  const response = await call('/api/teacher/modules/1/grades/publish');

  assert.equal(response.status, 200);
  assert.deepEqual(repository.calls.publishGrades[0], [3, 1]);
});

test('publication : type inconnu = 400 sans appel au dépôt', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);
  const response = await call('/api/teacher/modules/1/grades/publish', { type: 'quiz' });

  assert.equal(response.status, 400);
  assert.equal(repository.calls.publishGrades.length, 0);
});

test('notes : effacer une note déjà publiée = 409', async (t) => {
  const call = await start(t, createRepository({
    async saveGrades() { throw new Error('GRADE_PUBLISHED'); },
  }));
  const response = await call('/api/teacher/modules/1/grades', {
    grades: [{ studentId: 4, type: 'ds', value: null }],
  });

  assert.equal(response.status, 409);
  assert.equal(response.body.code, 'GRADE_PUBLISHED');
});