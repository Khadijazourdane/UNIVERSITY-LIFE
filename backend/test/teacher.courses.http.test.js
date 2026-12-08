import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

import { AuthError } from '../src/middleware/error-handler.js';

// Node runs this test file in its own process. The app resolves the upload
// directory during import, so capture an isolated path before running tests.
const uploadSandbox = await mkdtemp(path.join(tmpdir(), 'university-life-course-test-'));
after(() => rm(uploadSandbox, { recursive: true, force: true }));
const workingDirectory = process.cwd();
let createApp;
try {
  process.chdir(uploadSandbox);
  ({ createApp } = await import('../src/app.js'));
} finally {
  process.chdir(workingDirectory);
}
const {
  courseUploadDirectory,
  findOrphanFiles,
  resolveCourseFile,
} = await import('../src/modules/teacher/course-files.js');

const authService = {
  async me(token) {
    if (token === 'prof') return { user: { id_utilisateur: 7, role: 'professeur' } };
    if (token === 'autre') return { user: { id_utilisateur: 8, role: 'professeur' } };
    if (token === 'etu') return { user: { id_utilisateur: 9, role: 'etudiant' } };
    throw new AuthError('SESSION_INVALID');
  },
};

// Le professeur 7 (id 3) possède le cours 1 et l'affectation 10 ; le 8 (id 4) rien.
function createRepository({ storedFiles }) {
  const state = { published: [], deleted: [] };
  return {
    state,
    async findTeacherId(userId) { return { 7: 3, 8: 4 }[userId] ?? null; },
    async getCourseFile(teacherId, courseId) {
      return teacherId === 3 && courseId === 1
        ? { id_cours: 1, fichier_pdf: storedFiles.get(1) }
        : null;
    },
    async publishCourse(teacherId, assignmentId, title, file) {
      if (teacherId !== 3 || assignmentId !== 10) return null;
      state.published.push(file);
      return { id_cours: 2, titre: title, fichier_pdf: file };
    },
    async deleteCourse(teacherId, courseId) {
      if (teacherId !== 3 || courseId !== 1) return null;
      state.deleted.push(courseId);
      return storedFiles.get(1);
    },
  };
}

async function start(t, repository) {
  const server = createApp({ authService, teacherRepository: repository, trustProxyIp: '127.0.0.1' })
    .listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const { port } = server.address();

  return (requestPath, { method = 'GET', token = 'prof', body, contentType } = {}) =>
    new Promise((resolve, reject) => {
      const request = httpRequest({
        host: '127.0.0.1', port, path: requestPath, method, agent: false,
        headers: {
          'X-Forwarded-Proto': 'https',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': contentType, 'Content-Length': body.length } : {}),
        },
      }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve({
          status: response.statusCode,
          headers: response.headers,
          buffer: Buffer.concat(chunks),
        }));
      });
      request.on('error', reject);
      request.end(body);
    });
}

function multipart({ assignmentId = '10', title = 'Cours 1', content, filename = 'cours.pdf' }) {
  const boundary = `----test${randomUUID()}`;
  const field = (name, value) =>
    `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`;
  const body = Buffer.concat([
    Buffer.from(field('assignmentId', assignmentId) + field('title', title)),
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/pdf\r\n\r\n`),
    Buffer.from(content),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

async function uploadedNames() {
  await mkdir(courseUploadDirectory, { recursive: true });
  const names = await readdir(courseUploadDirectory);
  return new Set(names.filter((name) => /\.pdf$/i.test(name)));
}

async function newFiles(before) {
  return [...(await uploadedNames())].filter((name) => !before.has(name));
}

async function withStoredPdf(t, content = '%PDF-1.4 test') {
  await mkdir(courseUploadDirectory, { recursive: true });
  const name = `test-${randomUUID()}.pdf`;
  const filePath = path.join(courseUploadDirectory, name);
  await writeFile(filePath, content);
  t.after(() => rm(filePath, { force: true }));
  return { name, filePath };
}

test('les PDF ne sont plus servis publiquement sous /uploads', async (t) => {
  const { name } = await withStoredPdf(t);
  const call = await start(t, createRepository({ storedFiles: new Map() }));
  assert.equal((await call(`/uploads/courses/${name}`, { token: null })).status, 404);
});

test('téléchargement : le professeur propriétaire reçoit le PDF', async (t) => {
  const { name } = await withStoredPdf(t);
  const call = await start(t, createRepository({ storedFiles: new Map([[1, `uploads/courses/${name}`]]) }));
  const response = await call('/api/teacher/courses/1/file');

  assert.equal(response.status, 200);
  assert.match(response.headers['content-type'], /application\/pdf/);
  assert.equal(response.buffer.toString(), '%PDF-1.4 test');
});

test('téléchargement : autre professeur 404, étudiant 403, sans session 401, id invalide 400', async (t) => {
  const { name } = await withStoredPdf(t);
  const call = await start(t, createRepository({ storedFiles: new Map([[1, name]]) }));

  assert.equal((await call('/api/teacher/courses/1/file', { token: 'autre' })).status, 404);
  assert.equal((await call('/api/teacher/courses/1/file', { token: 'etu' })).status, 403);
  assert.equal((await call('/api/teacher/courses/1/file', { token: null })).status, 401);
  assert.equal((await call('/api/teacher/courses/abc/file')).status, 400);
});

test('téléchargement : fichier disparu du disque = 404 propre', async (t) => {
  const call = await start(t, createRepository({ storedFiles: new Map([[1, `${randomUUID()}.pdf`]]) }));
  assert.equal((await call('/api/teacher/courses/1/file')).status, 404);
});

test('téléchargement : un chemin piégé en base ne sort pas du dossier', async (t) => {
  const call = await start(t, createRepository({ storedFiles: new Map([[1, '../../package.json']]) }));
  assert.equal((await call('/api/teacher/courses/1/file')).status, 404);
});

test('dépôt valide : le PDF est conservé et seul son nom est enregistré', async (t) => {
  const before = await uploadedNames();
  const repository = createRepository({ storedFiles: new Map() });
  const call = await start(t, repository);
  const response = await call('/api/teacher/courses', { method: 'POST', ...multipart({ content: '%PDF-1.7 ok' }) });
  const created = await newFiles(before);
  t.after(() => Promise.all(created.map((name) => rm(path.join(courseUploadDirectory, name), { force: true }))));

  assert.equal(response.status, 201);
  assert.equal(created.length, 1);
  assert.equal(repository.state.published[0], created[0]);
  assert.ok(!repository.state.published[0].includes('/'));
});

test('dépôt : faux PDF (signature absente) = 415 et aucun fichier orphelin', async (t) => {
  const before = await uploadedNames();
  const repository = createRepository({ storedFiles: new Map() });
  const call = await start(t, repository);
  const response = await call('/api/teacher/courses', { method: 'POST', ...multipart({ content: 'MZ pas un pdf' }) });

  assert.equal(response.status, 415);
  assert.deepEqual(await newFiles(before), []);
  assert.equal(repository.state.published.length, 0);
});

test('dépôt : affectation non autorisée = 404 et le fichier est supprimé', async (t) => {
  const before = await uploadedNames();
  const call = await start(t, createRepository({ storedFiles: new Map() }));
  const response = await call('/api/teacher/courses', {
    method: 'POST', ...multipart({ assignmentId: '99', content: '%PDF-1.4' }),
  });

  assert.equal(response.status, 404);
  assert.deepEqual(await newFiles(before), []);
});

test('dépôt : titre vide = 400 et le fichier est supprimé', async (t) => {
  const before = await uploadedNames();
  const call = await start(t, createRepository({ storedFiles: new Map() }));
  const response = await call('/api/teacher/courses', {
    method: 'POST', ...multipart({ title: '  ', content: '%PDF-1.4' }),
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await newFiles(before), []);
});

test('suppression : la ligne ET le fichier disparaissent ; autre professeur 404', async (t) => {
  const { name, filePath } = await withStoredPdf(t);
  const repository = createRepository({ storedFiles: new Map([[1, `uploads/courses/${name}`]]) });
  const call = await start(t, repository);

  assert.equal((await call('/api/teacher/courses/1', { method: 'DELETE', token: 'autre' })).status, 404);
  assert.ok(existsSync(filePath));

  assert.equal((await call('/api/teacher/courses/1', { method: 'DELETE' })).status, 204);
  assert.equal(existsSync(filePath), false);
});

test('resolveCourseFile refuse les chemins hors dossier et les noms douteux', () => {
  const dir = path.resolve('x');
  assert.equal(resolveCourseFile('uploads/courses/a.pdf', dir), path.join(dir, 'a.pdf'));
  assert.equal(resolveCourseFile('..\\..\\secret.pdf', dir), path.join(dir, 'secret.pdf'));
  assert.equal(resolveCourseFile('../../.env', dir), null);
  assert.equal(resolveCourseFile('a.pdf.exe', dir), null);
  assert.equal(resolveCourseFile('', dir), null);
  assert.equal(resolveCourseFile(null, dir), null);
});

test('findOrphanFiles : ne liste que les fichiers non référencés et assez anciens', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'orphans-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const old = new Date(Date.now() - 3 * 60 * 60 * 1000);

  for (const name of ['kept.pdf', 'orphan.pdf', 'legacy.pdf', 'recent.pdf', 'notes.txt']) {
    await writeFile(path.join(directory, name), '%PDF-');
    if (name !== 'recent.pdf') await utimes(directory + path.sep + name, old, old);
  }

  const orphans = await findOrphanFiles({
    directory,
    referenced: ['kept.pdf', 'uploads/courses/legacy.pdf'],
  });

  assert.deepEqual(orphans, ['orphan.pdf']);
});

test('findOrphanFiles : dossier inexistant = liste vide', async () => {
  assert.deepEqual(
    await findOrphanFiles({ directory: path.join(tmpdir(), randomUUID()), referenced: [] }),
    [],
  );
});
