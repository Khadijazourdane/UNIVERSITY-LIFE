import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { test } from 'node:test';

import { createApp } from '../src/app.js';
import { AuthError } from '../src/middleware/error-handler.js';

const professor = { id_utilisateur: 7, role: 'professeur' };

// Faux service d'authentification : « prof » = professeur, « etu » = étudiant.
const authService = {
  async me(token) {
    if (token === 'prof') return { user: professor };
    if (token === 'etu') return { user: { id_utilisateur: 9, role: 'etudiant' } };
    throw new AuthError('SESSION_INVALID');
  },
};

function createFakeRepository(overrides = {}) {
  const calls = { saveGrades: [], saveAttendance: [], publishGrades: [] };
  const repository = {
    calls,
    async findTeacherId(userId) {
      return userId === 7 ? 3 : null;
    },
    async getModules() { return [{ id_module: 1, intitule: 'Programmation mobile' }]; },
    async getSessions() { return [{ id_seance: 5, id_groupe: 2, groupe: 'G2' }]; },
    async getAttendance() { return [{ id_etudiant: 11, isPresent: false }]; },
    async saveGrades(...args) { calls.saveGrades.push(args); },
    async publishGrades(...args) { calls.publishGrades.push(args); return 2; },
    async saveAttendance(...args) { calls.saveAttendance.push(args); },
    ...overrides,
  };
  return repository;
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

  // node:http et non fetch : fetch ajoute des en-têtes Sec-Fetch-* qui
  // font traiter la requête comme venant d'un navigateur (Bearer refusé).
  return (path, { method = 'GET', token = 'prof', body } = {}) => {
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
          resolve({ status: response.statusCode, json: async () => JSON.parse(text) });
        });
      });
      request.on('error', reject);
      request.end(payload);
    });
  };
}

test('sans session, /api/teacher répond 401 et non 500', async (t) => {
  const call = await start(t, createFakeRepository());
  assert.equal((await call('/api/teacher/modules', { token: null })).status, 401);
});

test('un étudiant ne peut pas utiliser les routes professeur (403)', async (t) => {
  const call = await start(t, createFakeRepository());
  assert.equal((await call('/api/teacher/modules', { token: 'etu' })).status, 403);
});

test('GET /modules renvoie les modules du professeur', async (t) => {
  const call = await start(t, createFakeRepository());
  const response = await call('/api/teacher/modules');
  assert.equal(response.status, 200);
  assert.equal((await response.json())[0].intitule, 'Programmation mobile');
});

test('un compte sans profil professeur reçoit 404', async (t) => {
  const repository = createFakeRepository({ async findTeacherId() { return null; } });
  const call = await start(t, repository);
  assert.equal((await call('/api/teacher/modules')).status, 404);
});

test('identifiant de module invalide : 400', async (t) => {
  const call = await start(t, createFakeRepository());
  const response = await call('/api/teacher/modules/abc/students');
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 'INVALID_MODULE_ID');
});

test('notes : valeur hors 0-20, type inconnu ou liste vide donnent 400', async (t) => {
  const repository = createFakeRepository();
  const call = await start(t, repository);
  const send = (grades) => call('/api/teacher/modules/1/grades', { method: 'POST', body: { grades } });

  assert.equal((await send([{ studentId: 1, type: 'ds', value: 21 }])).status, 400);
  assert.equal((await send([{ studentId: 1, type: 'ds', value: -1 }])).status, 400);
  assert.equal((await send([{ studentId: 1, type: 'oral', value: 10 }])).status, 400);
  assert.equal((await send([])).status, 400);
  assert.equal(repository.calls.saveGrades.length, 0);
});

test('notes valides : enregistrées pour le bon professeur et module', async (t) => {
  const repository = createFakeRepository();
  const call = await start(t, repository);
  const response = await call('/api/teacher/modules/1/grades', {
    method: 'POST',
    body: { grades: [{ studentId: 4, type: 'ds', value: 14.5 }] },
  });

  assert.equal(response.status, 200);
  assert.deepEqual(repository.calls.saveGrades[0][0], 3);
  assert.deepEqual(repository.calls.saveGrades[0][1], 1);
});

test('module non affecté : 403 au lieu de 500', async (t) => {
  const repository = createFakeRepository({
    async saveGrades() { throw new Error('MODULE_NOT_ASSIGNED'); },
  });
  const call = await start(t, repository);
  const response = await call('/api/teacher/modules/1/grades', {
    method: 'POST',
    body: { grades: [{ studentId: 4, type: 'ds', value: 10 }] },
  });
  assert.equal(response.status, 403);
});

test('séances : id_groupe est exposé pour filtrer les étudiants', async (t) => {
  const call = await start(t, createFakeRepository());
  const response = await call('/api/teacher/modules/1/sessions');
  assert.equal((await response.json())[0].id_groupe, 2);
});

test('GET présences d\'une séance renvoie les absents existants', async (t) => {
  const call = await start(t, createFakeRepository());
  const response = await call('/api/teacher/sessions/5/attendance');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), [{ id_etudiant: 11, isPresent: false }]);
});

test('présences : isPresent non booléen = 400, séance étrangère = 403', async (t) => {
  const repository = createFakeRepository({
    async saveAttendance() { throw new Error('SESSION_NOT_ASSIGNED'); },
  });
  const call = await start(t, repository);
  const send = (records) => call('/api/teacher/sessions/5/attendance', { method: 'POST', body: { records } });

  assert.equal((await send([{ studentId: 1, isPresent: 'oui' }])).status, 400);
  assert.equal((await send([{ studentId: 1, isPresent: true }])).status, 403);
});

test('publication des notes : renvoie le nombre de notes publiées', async (t) => {
  const repository = createFakeRepository();
  const call = await start(t, repository);
  const response = await call('/api/teacher/modules/1/grades/publish', { method: 'POST' });

  assert.equal(response.status, 200);
  assert.equal((await response.json()).published, 2);
  assert.deepEqual(repository.calls.publishGrades[0], [3, 1]);
});

test('publication des notes : aucune note = 409', async (t) => {
  const repository = createFakeRepository({ async publishGrades() { return 0; } });
  const call = await start(t, repository);
  const response = await call('/api/teacher/modules/1/grades/publish', { method: 'POST' });

  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, 'NO_GRADES_TO_PUBLISH');
});

test('publication des notes : module invalide 400, non affecté 403, étudiant 403', async (t) => {
  const repository = createFakeRepository({
    async publishGrades() { throw new Error('MODULE_NOT_ASSIGNED'); },
  });
  const call = await start(t, repository);

  assert.equal((await call('/api/teacher/modules/abc/grades/publish', { method: 'POST' })).status, 400);
  assert.equal((await call('/api/teacher/modules/1/grades/publish', { method: 'POST' })).status, 403);
  assert.equal((await call('/api/teacher/modules/1/grades/publish', { method: 'POST', token: 'etu' })).status, 403);
});

test('publication de cours sans fichier PDF : 400', async (t) => {
  const call = await start(t, createFakeRepository());
  const response = await call('/api/teacher/courses', { method: 'POST', body: {} });
  assert.equal(response.status, 400);
});