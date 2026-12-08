import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { test } from 'node:test';

import { createApp } from '../src/app.js';
import { AuthError } from '../src/middleware/error-handler.js';
import { createTeacherRepository } from '../src/modules/teacher/teacher.repository.js';

const authService = {
  async me(token) {
    if (token === 'prof') return { user: { id_utilisateur: 7, role: 'professeur' } };
    if (token === 'sans-profil') return { user: { id_utilisateur: 8, role: 'professeur' } };
    if (token === 'etu') return { user: { id_utilisateur: 9, role: 'etudiant' } };
    throw new AuthError('SESSION_INVALID');
  },
};

// Le professeur (utilisateur 7) reçoit les notifications 1 et 2 ;
// la notification 3 appartient à un autre utilisateur.
function createRepository() {
  const state = { read: [] };
  const rows = [
    { id_notification: 2, titre: 'Horaire', message: 'Séance déplacée', date_envoi: '2026-11-18T09:00:00.000Z', lue: true },
    { id_notification: 1, titre: 'Groupe', message: 'G2 affecté', date_envoi: '2026-11-20T09:00:00.000Z', lue: false },
  ];
  return {
    state,
    async findTeacherId(userId) { return userId === 7 ? 3 : null; },
    async getNotifications(userId) { state.listedFor = userId; return rows; },
    async markNotificationRead(userId, id) {
      if (userId !== 7 || ![1, 2].includes(id)) return false;
      state.read.push(id);
      return true;
    },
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

  return (path, { method = 'GET', token = 'prof' } = {}) => new Promise((resolve, reject) => {
    const request = httpRequest({
      host: '127.0.0.1', port, path, method, agent: false,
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

test('liste les notifications du professeur connecté', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);

  const response = await call('/api/teacher/notifications');

  assert.equal(response.status, 200);
  assert.equal(response.body.length, 2);
  assert.equal(response.body[1].lue, false);
  assert.equal(repository.state.listedFor, 7);
});

test('marque une notification comme lue (204)', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);

  const response = await call('/api/teacher/notifications/1/read', { method: 'POST' });

  assert.equal(response.status, 204);
  assert.deepEqual(repository.state.read, [1]);
});

test('refuse la notification d\'un autre utilisateur (404)', async (t) => {
  const repository = createRepository();
  const call = await start(t, repository);

  const response = await call('/api/teacher/notifications/3/read', { method: 'POST' });

  assert.equal(response.status, 404);
  assert.deepEqual(repository.state.read, []);
});

test('refuse un identifiant invalide (400)', async (t) => {
  const call = await start(t, createRepository());

  const response = await call('/api/teacher/notifications/abc/read', { method: 'POST' });

  assert.equal(response.status, 400);
});

test('refuse sans session, hors rôle professeur et sans profil', async (t) => {
  const call = await start(t, createRepository());

  assert.equal((await call('/api/teacher/notifications', { token: null })).status, 401);
  assert.equal((await call('/api/teacher/notifications', { token: 'etu' })).status, 403);
  assert.equal((await call('/api/teacher/notifications', { token: 'sans-profil' })).status, 404);
});

test('le SQL ne lit que les notifications du destinataire', async () => {
  const queries = [];
  const pool = {
    async query(text, params) {
      queries.push({ text, params });
      return { rows: [], rowCount: 0 };
    },
  };
  const repository = createTeacherRepository(pool);

  await repository.getNotifications(7);
  assert.match(queries[0].text, /WHERE n\.id_utilisateur = \$1/);
  assert.deepEqual(queries[0].params, [7]);

  // Notification d'un autre utilisateur : aucune écriture dans notification_lecture.
  assert.equal(await repository.markNotificationRead(7, 3), false);
  assert.equal(queries.length, 2);
  assert.ok(!queries.some((q) => q.text.includes('INSERT INTO notification_lecture')));
});