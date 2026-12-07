import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { test } from 'node:test';

import { createApp } from '../src/app.js';
import { AuthError } from '../src/middleware/error-handler.js';

const authService = {
  async me(token) {
    if (token === 'prof') return { user: { id_utilisateur: 7, role: 'professeur' } };
    if (token === 'sans-profil') return { user: { id_utilisateur: 8, role: 'professeur' } };
    if (token === 'etu') return { user: { id_utilisateur: 9, role: 'etudiant' } };
    throw new AuthError('SESSION_INVALID');
  },
};

const timetable = [
  {
    id_emploi: 1,
    jour: 'lundi',
    heure_debut: '08:30',
    heure_fin: '10:30',
    salle: 'A12',
    id_module: 1,
    code: 'INF101',
    module: 'Programmation mobile',
    id_groupe: 2,
    groupe: 'G1',
  },
  {
    id_emploi: 2,
    jour: 'jeudi',
    heure_debut: '14:00',
    heure_fin: '16:00',
    salle: 'B3',
    id_module: 2,
    code: 'INF102',
    module: 'Bases de données',
    id_groupe: 3,
    groupe: 'G2',
  },
];

function createRepository(rows = timetable) {
  const calls = [];
  return {
    calls,
    async findTeacherId(userId) { return userId === 7 ? 3 : null; },
    async getTimetable(teacherId) { calls.push(teacherId); return rows; },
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

  return (path, token = 'prof') => new Promise((resolve, reject) => {
    const request = httpRequest({
      host: '127.0.0.1', port, path, agent: false,
      headers: {
        'X-Forwarded-Proto': 'https',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
    request.end();
  });
}

test('GET /timetable renvoie les créneaux du professeur connecté', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);
  const response = await call('/api/teacher/timetable');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, timetable);
  assert.deepEqual(repository.calls, [3]);
});

test('GET /timetable : liste vide si aucun créneau', async (t) => {
  const call = await start(t, createRepository([]));
  const response = await call('/api/teacher/timetable');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
});

test('GET /timetable : 401 sans session, 403 étudiant, 404 sans profil', async (t) => {
  const call = await start(t, createRepository());

  assert.equal((await call('/api/teacher/timetable', null)).status, 401);
  assert.equal((await call('/api/teacher/timetable', 'etu')).status, 403);
  assert.equal((await call('/api/teacher/timetable', 'sans-profil')).status, 404);
});