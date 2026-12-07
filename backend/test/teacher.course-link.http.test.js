import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import path from 'node:path';
import { test } from 'node:test';

import { createApp } from '../src/app.js';
import { AuthError } from '../src/middleware/error-handler.js';
import { courseUploadDirectory } from '../src/modules/teacher/course-files.js';
import { createFileLinks } from '../src/modules/files/file-links.js';

const authService = {
  async me(token) {
    if (token === 'prof') return { user: { id_utilisateur: 7, role: 'professeur' } };
    if (token === 'autre') return { user: { id_utilisateur: 8, role: 'professeur' } };
    if (token === 'etu') return { user: { id_utilisateur: 9, role: 'etudiant' } };
    throw new AuthError('SESSION_INVALID');
  },
};

// Le professeur 7 (id 3) possède le cours 1 ; le 8 (id 4) n'a rien.
function createRepository(storedName) {
  return {
    async findTeacherId(userId) { return { 7: 3, 8: 4 }[userId] ?? null; },
    async getCourseFile(teacherId, courseId) {
      return teacherId === 3 && courseId === 1
        ? { id_cours: 1, fichier_pdf: storedName }
        : null;
    },
    async findCourseFile(courseId) {
      return courseId === 1 && storedName
        ? { id_cours: 1, fichier_pdf: storedName }
        : null;
    },
  };
}

async function storedPdf(t) {
  await mkdir(courseUploadDirectory, { recursive: true });
  const name = `test-${randomUUID()}.pdf`;
  const filePath = path.join(courseUploadDirectory, name);
  await writeFile(filePath, '%PDF-1.4 contenu du cours');
  t.after(() => rm(filePath, { force: true }));
  return name;
}

async function start(t, { storedName, clock }) {
  const links = createFileLinks({ secret: 'test', ttlSeconds: 60, now: () => clock.now });
  const server = createApp({
    authService,
    teacherRepository: createRepository(storedName),
    fileLinks: links,
    trustProxyIp: '127.0.0.1',
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const { port } = server.address();

  return (requestPath, { method = 'GET', token } = {}) =>
    new Promise((resolve, reject) => {
      const request = httpRequest({
        host: '127.0.0.1', port, path: requestPath, method, agent: false,
        headers: {
          'X-Forwarded-Proto': 'https',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          const buffer = Buffer.concat(chunks);
          let json = null;
          try { json = JSON.parse(buffer.toString()); } catch { /* PDF */ }
          resolve({ status: response.statusCode, headers: response.headers, buffer, json });
        });
      });
      request.on('error', reject);
      request.end();
    });
}

const toPath = (url) => {
  const parsed = new URL(url);
  return `${parsed.pathname}${parsed.search}`;
};

test('le propriétaire obtient une URL absolue signée, ouvrable sans session', async (t) => {
  const clock = { now: Date.UTC(2026, 11, 6, 12) };
  const call = await start(t, { storedName: await storedPdf(t), clock });

  const link = await call('/api/teacher/courses/1/file-link', { method: 'POST', token: 'prof' });

  assert.equal(link.status, 200);
  assert.equal(link.json.expiresInSeconds, 60);
  assert.match(link.json.url, /^https:\/\/127\.0\.0\.1:\d+\/api\/files\/courses\/1\?exp=\d+&sig=[\w-]+$/);

  // Aucun jeton, aucun cookie : le lien suffit.
  const file = await call(toPath(link.json.url));
  assert.equal(file.status, 200);
  assert.match(file.headers['content-type'], /application\/pdf/);
  assert.match(file.headers['content-disposition'], /^inline;/);
  assert.equal(file.headers['cache-control'], 'private, no-store');
  assert.equal(file.buffer.toString(), '%PDF-1.4 contenu du cours');
});

test('demander un lien : autre professeur 404, étudiant 403, sans session 401, id invalide 400', async (t) => {
  const clock = { now: Date.UTC(2026, 11, 6, 12) };
  const call = await start(t, { storedName: await storedPdf(t), clock });
  const post = (token, id = 1) =>
    call(`/api/teacher/courses/${id}/file-link`, { method: 'POST', token });

  assert.equal((await post('autre')).status, 404);
  assert.equal((await post('etu')).status, 403);
  assert.equal((await post(undefined)).status, 401);
  assert.equal((await post('prof', 'abc')).status, 400);
  assert.equal((await post('prof', 99)).status, 404);
});

test('le lien expire après 60 secondes', async (t) => {
  const clock = { now: Date.UTC(2026, 11, 6, 12) };
  const call = await start(t, { storedName: await storedPdf(t), clock });
  const { json } = await call('/api/teacher/courses/1/file-link', { method: 'POST', token: 'prof' });

  clock.now += 59_000;
  assert.equal((await call(toPath(json.url))).status, 200);

  clock.now += 2_000;
  const expired = await call(toPath(json.url));
  assert.equal(expired.status, 403);
  assert.equal(expired.json.code, 'FILE_LINK_INVALID');
});

test('un lien modifié, incomplet ou emprunté pour un autre cours est refusé', async (t) => {
  const clock = { now: Date.UTC(2026, 11, 6, 12) };
  const call = await start(t, { storedName: await storedPdf(t), clock });
  const { json } = await call('/api/teacher/courses/1/file-link', { method: 'POST', token: 'prof' });
  const valid = new URL(json.url);

  const forged = new URL(valid);
  forged.searchParams.set('sig', `${valid.searchParams.get('sig').slice(0, -1)}x`);
  const longer = new URL(valid);
  longer.searchParams.set('exp', String(Number(valid.searchParams.get('exp')) + 3600));

  for (const candidate of [
    `${forged.pathname}${forged.search}`,
    `${longer.pathname}${longer.search}`,
    `/api/files/courses/2${valid.search}`,
    '/api/files/courses/1',
    '/api/files/courses/1?exp=1&sig=abc',
    `/api/files/courses/abc${valid.search}`,
  ]) {
    assert.equal((await call(candidate)).status, 403, candidate);
  }
});

test('lien valide mais fichier supprimé : 404 propre', async (t) => {
  const clock = { now: Date.UTC(2026, 11, 6, 12) };
  const call = await start(t, { storedName: await storedPdf(t), clock });
  const { json } = await call('/api/teacher/courses/1/file-link', { method: 'POST', token: 'prof' });

  const missing = await start(t, { storedName: `${randomUUID()}.pdf`, clock });
  const { json: link } = await missing('/api/teacher/courses/1/file-link', { method: 'POST', token: 'prof' });

  assert.equal((await missing(toPath(link.url))).status, 404, 'fichier absent du disque');
  assert.equal((await call(toPath(json.url))).status, 200);
});