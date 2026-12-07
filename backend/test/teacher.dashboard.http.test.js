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

const profile = {
  id_professeur: 3,
  nom: 'Alaoui',
  prenom: 'Laila',
  email: 'laila@uiz.ac.ma',
  specialite: 'Informatique',
};

const dashboard = {
  modules: 2,
  groupes: 3,
  etudiants: 61,
  cours: 4,
  seances_aujourdhui: [{
    id_seance: 5,
    heure_debut: '08:30',
    heure_fin: '10:30',
    salle: 'A12',
    type: 'cours',
    id_module: 1,
    module: 'Programmation mobile',
    groupe: 'G1',
  }],
};

function createRepository() {
  const calls = { getProfile: [], getDashboard: [] };
  return {
    calls,
    async findTeacherId(userId) { return userId === 7 ? 3 : null; },
    async getProfile(teacherId) { calls.getProfile.push(teacherId); return profile; },
    async getDashboard(teacherId) { calls.getDashboard.push(teacherId); return dashboard; },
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
        text,
        body: text ? JSON.parse(text) : null,
      }));
    });
    request.on('error', reject);
    request.end();
  });
}

test('GET /profile renvoie l’identité du professeur connecté', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);
  const response = await call('/api/teacher/profile');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, profile);
  assert.deepEqual(repository.calls.getProfile, [3]);
  assert.ok(!('mot_de_passe' in response.body));
});

test('GET /dashboard renvoie les chiffres et les séances du jour', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);
  const response = await call('/api/teacher/dashboard');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, dashboard);
  assert.deepEqual(repository.calls.getDashboard, [3]);
});

test('profil et dashboard : 401 sans session, 403 étudiant, 404 sans profil', async (t) => {
  const call = await start(t, createRepository());

  for (const path of ['/api/teacher/profile', '/api/teacher/dashboard']) {
    assert.equal((await call(path, null)).status, 401);
    assert.equal((await call(path, 'etu')).status, 403);
    assert.equal((await call(path, 'sans-profil')).status, 404);
  }
});