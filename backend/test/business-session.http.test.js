import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { copyFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

import { createApp } from '../src/app.js';
import { uploadDirectory } from '../src/middleware/course-upload.js';
import { AuthError } from '../src/middleware/error-handler.js';
import { SESSION_COOKIE } from '../src/modules/auth/auth.transport.js';
import { createStudentRepository } from '../src/modules/student/student.repository.js';
import { createAdminAttestationsRepository } from '../src/modules/admin/admin-attestations.repository.js';

const webOrigin = 'https://application.example.test';
const publicOrigin = 'https://public.example.test';
const cookie = `${SESSION_COOKIE}=fixture-admin`;
const path = '/api/admin/filieres';

const studentGrades = [
  { userId: 2, published: true, module: 'Algorithmique', score: 16 },
  { userId: 2, published: false, module: 'Réseaux', score: 12 },
  { userId: 3, published: true, module: 'Bases de données', score: 19 },
];

const studentAbsences = [
  { userId: 2, module: 'Algorithmique', date: '2026-11-12', isJustified: true },
  { userId: 3, module: 'Réseaux', date: '2026-11-05', isJustified: false },
];

const studentIds = new Map([
  ['fixture-student', 2],
  ['fixture-other-student', 3],
  ['fixture-student-without-group', 4],
  ['fixture-student-without-profile', 5],
]);
const studentGroups = new Map([[2, 10], [3, 20]]);
const firstSlot = {
  course: 'Algorithmique', day: 'Lundi', startTime: '09 h 00',
  endTime: '10 h 30', room: 'Salle A04',
};
const secondSlot = {
  course: 'Réseaux', day: 'Mardi', startTime: '14 h 00',
  endTime: '15 h 30', room: 'Salle B12',
};
const timetableByGroup = new Map([[10, [firstSlot]], [20, [secondSlot]]]);
const generalAnnouncement = {
  id: 1, title: 'Annonce générale', message: 'Information pour tous.',
  sentAt: '2026-12-01T09:00:00.000Z',
};
const firstGroupAnnouncement = {
  id: 2, title: 'Groupe A', message: 'Salle A04.',
  sentAt: '2026-12-02T09:00:00.000Z',
};
const secondGroupAnnouncement = {
  id: 3, title: 'Groupe B', message: 'Salle B12.',
  sentAt: '2026-12-03T09:00:00.000Z',
};
const individualAnnouncement = {
  id: 4, title: 'Annonce individuelle', message: 'Message pour le premier étudiant.',
  sentAt: '2026-12-04T09:00:00.000Z',
};
const announcementWithoutGroup = {
  id: 5, title: 'Annonce individuelle sans groupe', message: 'Message pour le troisième étudiant.',
  sentAt: '2026-12-05T09:00:00.000Z',
};
const announcements = [
  { notice: announcementWithoutGroup, userId: 4, groupId: null },
  { notice: individualAnnouncement, userId: 2, groupId: null },
  { notice: secondGroupAnnouncement, userId: null, groupId: 20 },
  { notice: firstGroupAnnouncement, userId: null, groupId: 10 },
  { notice: generalAnnouncement, userId: null, groupId: null },
];

async function start(t, { withStudentRepository = true, withCoursePdfs = false, storedCoursePaths = [] } = {}) {
  const attestations = [];
  const courses = [
    { id: 1, group: 10, title: 'Introduction SQL', module: 'Bases de données' },
    { id: 2, group: 20, title: 'Introduction réseau', module: 'Réseaux' },
  ];
  if (withCoursePdfs) {
    const sample = new URL('../../assets/student/introduction-sql.pdf', import.meta.url);
    for (const course of courses) {
      const name = `${randomUUID()}.pdf`;
      const file = join(uploadDirectory, name);
      await copyFile(sample, file);
      t.after(() => unlink(file));
      const legacyPath = `uploads/courses/${name}`;
      course.filePath = course.id === 1 ? legacyPath : name;
      storedCoursePaths.push(legacyPath);
    }
    courses.push({
      id: 3, group: 10, title: 'Support mal configuré', module: 'Algorithmique',
      filePath: 'uploads/courses/../private.pdf',
    });
  }
  const server = createApp({
    trustProxyIp: '127.0.0.1',
    webOrigins: [webOrigin],
    corsOrigins: [publicOrigin],
    authService: {
      async me(token) {
        if (studentIds.has(token)) {
          return {
            user: {
              id_utilisateur: studentIds.get(token),
              role: 'etudiant',
            },
          };
        }
        if (token !== 'fixture-admin') throw new AuthError('SESSION_INVALID');
        return { user: { id_utilisateur: 1, role: 'admin' } };
      },
    },
    adminRepository: {
      async getFilieres() { return []; },
      async createFiliere(values) { return { id: 42, ...values }; },
      async deleteFiliere() { return true; },
    },
    adminAttestationsRepository: createAdminAttestationsRepository(null, {
      async commit(operation) {
        return operation({ async query(sql, [id, pdf]) {
        assert.match(sql, /document_pdf = \$2/);
        assert.equal(typeof pdf, 'string');
        assert.match(pdf, /^JVBERi0/);
        const item = attestations.find(({ request }) => request.id === id);
        if (!item || item.request.status === 'refused' || item.pdf) {
          return { rows: [] };
        }
        item.pdf = pdf;
        item.request.status = 'accepted';
        return { rows: [{ id_utilisateur: item.userId }] };
        } });
      },
    }),
    studentRepository: withStudentRepository ? createStudentRepository({
      async query(sql, [userId, secondParameter]) {
        if (sql.startsWith('INSERT INTO demande_attestation')) {
          assert.match(sql, /SELECT e\.id_etudiant, \$2\s+FROM etudiant e\s+WHERE e\.id_utilisateur = \$1/);
          if (userId === 5) return { rows: [] };
          const request = {
            id: attestations.length + 1,
            type: secondParameter,
            status: 'pending',
            requestedAt: '2026-12-03T10:00:00.000Z',
          };
          attestations.unshift({ userId, request });
          return { rows: [request] };
        }
        if (sql.startsWith('SELECT d.document_pdf')) {
          assert.match(sql, /e\.id_utilisateur = \$1 AND d\.id_demande = \$2/);
          assert.match(sql, /d\.statut = 'accepted' AND d\.document_pdf IS NOT NULL/);
          const item = attestations.find(({ request, userId: owner }) =>
            owner === userId && request.id === secondParameter && request.status === 'accepted');
          return { rows: item?.pdf ? [{ document_pdf: item.pdf }] : [] };
        }
        if (sql.includes('JOIN demande_attestation d')) {
          assert.match(sql, /JOIN demande_attestation d ON d\.id_etudiant = e\.id_etudiant/);
          assert.match(sql, /WHERE e\.id_utilisateur = \$1/);
          assert.match(sql, /ORDER BY d\.date_demande DESC, d\.id_demande DESC/);
          return {
            rows: attestations.filter((item) => item.userId === userId).map(({ request, pdf }) => ({
              ...request, pdfAvailable: request.status === 'accepted' && Boolean(pdf),
            })),
          };
        }
        if (sql.includes('JOIN cours c')) {
          assert.match(sql, /JOIN affectation af ON af\.id_groupe = e\.id_groupe/);
          assert.match(sql, /JOIN cours c ON c\.id_affectation = af\.id_affectation/);
          assert.match(sql, /WHERE e\.id_utilisateur = \$1/);
          const ownCourses = courses.filter((course) => course.group === studentGroups.get(userId));
          if (sql.includes('SELECT c.fichier_pdf')) {
            assert.match(sql, /AND c\.id_cours = \$2/);
            const course = ownCourses.find((item) => item.id === secondParameter);
            return { rows: course ? [{ fichier_pdf: course.filePath }] : [] };
          }
          return { rows: ownCourses.map(({ id, title, module }) => ({ id, title, module })) };
        }
        if (sql.includes('JOIN notification n')) {
          assert.match(sql, /JOIN notification n ON \(\s*n\.id_utilisateur = e\.id_utilisateur\s+OR \(n\.id_utilisateur IS NULL AND \(n\.id_groupe IS NULL OR n\.id_groupe = e\.id_groupe\)\)\s*\)/);
          assert.match(sql, /WHERE e\.id_utilisateur = \$1/);
          assert.match(sql, /ORDER BY n\.date_envoi DESC, n\.id_notification DESC/);
          const groupId = studentGroups.get(userId);
          return {
            rows: announcements.filter((item) => item.userId === null
              ? item.groupId === null || item.groupId === groupId
              : item.userId === userId).map(({ notice }) => notice),
          };
        }
        if (sql.includes('JOIN emploi_du_temps t')) {
          assert.match(sql, /JOIN emploi_du_temps t ON t\.id_groupe = e\.id_groupe/);
          assert.match(sql, /ON af\.id_affectation = t\.id_affectation\s+AND af\.id_groupe = t\.id_groupe/);
          assert.match(sql, /JOIN module m ON m\.id_module = af\.id_module/);
          assert.match(sql, /WHERE e\.id_utilisateur = \$1/);
          assert.match(sql, /ORDER BY ARRAY_POSITION/);
          return { rows: timetableByGroup.get(studentGroups.get(userId)) ?? [] };
        }
        if (sql.includes('JOIN absence a')) {
          assert.match(sql, /JOIN absence a ON a\.id_etudiant = e\.id_etudiant/);
          assert.match(sql, /JOIN seance s ON s\.id_seance = a\.id_seance/);
          assert.match(sql, /JOIN affectation af ON af\.id_affectation = s\.id_affectation/);
          assert.match(sql, /JOIN module m ON m\.id_module = af\.id_module/);
          assert.match(sql, /WHERE e\.id_utilisateur = \$1/);
          assert.match(sql, /a\.justifiee AS "isJustified"/);
          return {
            rows: studentAbsences
              .filter((absence) => absence.userId === userId)
              .map(({ module, date, isJustified }) => ({ module, date, isJustified })),
          };
        }
        assert.match(sql, /JOIN note n ON n\.id_etudiant = e\.id_etudiant/);
        assert.match(sql, /WHERE e\.id_utilisateur = \$1\s+AND n\.publiee IS TRUE/);
        assert.match(sql, /AVG\(n\.valeur\)::double precision AS score/);
        assert.match(sql, /GROUP BY m\.id_module, m\.intitule/);
        return {
          rows: studentGrades
            .filter((grade) => grade.userId === userId && grade.published)
            .map(({ module, score }) => ({ module, score })),
        };
      },
    }) : undefined,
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
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('access-control-allow-origin'),
      origin === webOrigin ? origin : null);
    if (origin === webOrigin) {
      assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
    }
    assert.equal((await response.json()).error.code, 'SESSION_INVALID');
  }
});

test('les routes étudiantes et le PDF exigent une session étudiante', async (t) => {
  const request = await start(t, { withCoursePdfs: true });
  for (const route of [
    'grades', 'absences', 'timetable', 'courses', 'attestations', 'notifications',
    'courses/1/pdf',
  ]) {
    const url = `/api/student/${route}`;
    const anonymous = await request(url);
    assert.equal(anonymous.status, 401, route);
    await anonymous.body.cancel();
    const admin = await request(url, { headers: { Cookie: cookie } });
    assert.equal(admin.status, 403, route);
    await admin.body.cancel();
    const student = await request(url, {
      headers: { Cookie: `${SESSION_COOKIE}=fixture-student` },
    });
    assert.equal(student.status, 200, route);
    assert.equal(student.headers.get('cache-control'), 'no-store');
    if (route.endsWith('/pdf')) {
      assert.match(student.headers.get('content-type'), /^application\/pdf/);
      assert.equal(Buffer.from(await student.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    } else {
      assert.ok(Array.isArray(await student.json()));
    }
  }
});

test('le catalogue et le téléchargement sont filtrés par groupe, y compris par URL directe', async (t) => {
  const storedCoursePaths = [];
  const request = await start(t, { withCoursePdfs: true, storedCoursePaths });
  const browserHeaders = (token) => ({
    Cookie: `${SESSION_COOKIE}=${token}`,
    Origin: webOrigin,
  });

  for (const [token, ownPath, foreignPath] of [
    ['fixture-student', '/api/student/courses/1/pdf', '/api/student/courses/2/pdf'],
    ['fixture-other-student', '/api/student/courses/2/pdf', '/api/student/courses/1/pdf'],
  ]) {
    const headers = browserHeaders(token);
    const catalogue = await request('/api/student/courses?id_groupe=20', { headers });
    assert.equal(catalogue.status, 200);
    const documents = await catalogue.json();
    assert.ok(documents.some(({ pdfPath }) => pdfPath === ownPath));
    assert.ok(documents.every(({ pdfPath }) => pdfPath !== foreignPath));
    assert.deepEqual(Object.keys(documents[0]).sort(), ['module', 'pdfPath', 'title']);

    const pdf = await request(ownPath, { headers });
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers.get('content-type'), /^application\/pdf/);
    await pdf.body.cancel();

    const foreign = await request(foreignPath, { headers });
    const missing = await request('/api/student/courses/999/pdf', { headers });
    assert.equal(foreign.status, 404);
    assert.equal(missing.status, 404);
    assert.deepEqual(await foreign.json(), await missing.json());
  }

  const noGroup = await request('/api/student/courses', {
    headers: browserHeaders('fixture-student-without-group'),
  });
  assert.equal(noGroup.status, 200);
  assert.deepEqual(await noGroup.json(), []);

  const badPath = await request('/api/student/courses/3/pdf', {
    headers: browserHeaders('fixture-student'),
  });
  assert.equal(badPath.status, 404);
  await badPath.body.cancel();

  const legacyUrl = await request(`/${storedCoursePaths[0]}`);
  assert.equal(legacyUrl.status, 404);
  await legacyUrl.body.cancel();
});

test('les notes utilisent le compte de la session et excluent les notes non publiées', async (t) => {
  const request = await start(t);
  const url = '/api/student/grades';
  const own = await request(`${url}?id_utilisateur=3`, {
    headers: { Cookie: `${SESSION_COOKIE}=fixture-student` },
  });
  assert.equal(own.status, 200);
  assert.deepEqual(await own.json(), [{ module: 'Algorithmique', score: 16 }]);

  const other = await request(url, {
    headers: { Cookie: `${SESSION_COOKIE}=fixture-other-student` },
  });
  assert.equal(other.status, 200);
  assert.deepEqual(await other.json(), [{ module: 'Bases de données', score: 19 }]);
});

test('les notes signalent une indisponibilité si PostgreSQL est absent', async (t) => {
  const request = await start(t, { withStudentRepository: false });
  const response = await request('/api/student/grades', {
    headers: { Cookie: `${SESSION_COOKIE}=fixture-student` },
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'STUDENT_GRADES_UNAVAILABLE');
});

test('les absences sont propres au compte de la session et conservent la justification', async (t) => {
  const request = await start(t);
  const url = '/api/student/absences';
  const own = await request(`${url}?id_utilisateur=3`, {
    headers: { Cookie: `${SESSION_COOKIE}=fixture-student` },
  });
  assert.equal(own.status, 200);
  assert.deepEqual(await own.json(), [
    { module: 'Algorithmique', date: '2026-11-12', isJustified: true },
  ]);

  const other = await request(url, {
    headers: { Cookie: `${SESSION_COOKIE}=fixture-other-student` },
  });
  assert.equal(other.status, 200);
  assert.deepEqual(await other.json(), [
    { module: 'Réseaux', date: '2026-11-05', isJustified: false },
  ]);
});

test('le planning utilise le groupe de la session et accepte un étudiant sans groupe', async (t) => {
  const request = await start(t);
  for (const [token, expected] of [
    ['fixture-student', [firstSlot]],
    ['fixture-other-student', [secondSlot]],
    ['fixture-student-without-group', []],
  ]) {
    const response = await request('/api/student/timetable?id_groupe=20', {
      headers: { Cookie: `${SESSION_COOKIE}=${token}` },
    });
    assert.equal(response.status, 200, token);
    assert.deepEqual(await response.json(), expected);
  }
});

test('les notifications individuelles restent privées et complètent les annonces du groupe', async (t) => {
  const request = await start(t);
  for (const [token, expected] of [
    ['fixture-student', [individualAnnouncement, firstGroupAnnouncement, generalAnnouncement]],
    ['fixture-other-student', [secondGroupAnnouncement, generalAnnouncement]],
    ['fixture-student-without-group', [announcementWithoutGroup, generalAnnouncement]],
  ]) {
    const response = await request('/api/student/notifications?id_groupe=20&id_utilisateur=2', {
      headers: { Cookie: `${SESSION_COOKIE}=${token}` },
    });
    assert.equal(response.status, 200, token);
    assert.deepEqual(await response.json(), expected);
  }
});

test('une demande d’attestation est isolée par utilisateur et exige un contexte valide', async (t) => {
  const request = await start(t);
  const url = '/api/student/attestations';
  const studentCookie = `${SESSION_COOKIE}=fixture-student`;
  const post = (headers, type = 'Attestation de scolarité') => request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ type, id_utilisateur: 3 }),
  });

  for (const [headers, status] of [
    [{ Origin: webOrigin, 'X-Session-Transport': 'cookie' }, 401],
    [{ Cookie: cookie, Origin: webOrigin, 'X-Session-Transport': 'cookie' }, 403],
    [{ Cookie: studentCookie, Origin: publicOrigin, 'X-Session-Transport': 'cookie' }, 403],
  ]) {
    const denied = await post(headers);
    assert.equal(denied.status, status);
    await denied.body.cancel();
  }

  const validHeaders = {
    Cookie: studentCookie, Origin: webOrigin, 'X-Session-Transport': 'cookie',
  };
  const invalid = await post(validHeaders, 'Type inconnu');
  assert.equal(invalid.status, 400);
  await invalid.body.cancel();

  const unknownProfile = await post({
    ...validHeaders, Cookie: `${SESSION_COOKIE}=fixture-student-without-profile`,
  });
  assert.equal(unknownProfile.status, 404);
  assert.equal((await unknownProfile.json()).error.code, 'STUDENT_PROFILE_NOT_FOUND');

  const created = await post(validHeaders);
  assert.equal(created.status, 201);
  const attestation = await created.json();
  assert.deepEqual(attestation, {
    id: 1,
    type: 'Attestation de scolarité',
    status: 'pending',
    requestedAt: '2026-12-03T10:00:00.000Z',
  });

  const own = await request(url, { headers: { Cookie: studentCookie } });
  assert.deepEqual(await own.json(), [{ ...attestation, pdfAvailable: false }]);
  const other = await request(url, {
    headers: { Cookie: `${SESSION_COOKIE}=fixture-other-student` },
  });
  assert.deepEqual(await other.json(), []);
});

test('le PDF déposé par un administrateur devient téléchargeable uniquement par son auteur', async (t) => {
  const request = await start(t);
  const sessionHeaders = (token) => ({
    Cookie: `${SESSION_COOKIE}=${token}`,
    Origin: webOrigin,
    'X-Session-Transport': 'cookie',
  });
  const student = sessionHeaders('fixture-student');
  const admin = sessionHeaders('fixture-admin');
  const other = sessionHeaders('fixture-other-student');
  const prefix = '/api/student/attestations';

  const created = await request(prefix, {
    method: 'POST',
    headers: { ...student, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'Attestation de scolarité' }),
  });
  assert.equal(created.status, 201);
  const { id } = await created.json();
  const download = `${prefix}/${id}/pdf`;
  const unavailable = await request(download, { headers: student });
  assert.equal(unavailable.status, 404);
  await unavailable.body.cancel();

  const bytes = Buffer.from('%PDF-1.4\n%%EOF\n');
  const publish = (headers, content = bytes) => {
    const body = new FormData();
    body.append('file', new Blob([content], { type: 'application/pdf' }), 'attestation.pdf');
    return request(`/api/admin/attestations/${id}/pdf`, { method: 'POST', headers, body });
  };
  const forbidden = await publish(student);
  assert.equal(forbidden.status, 403);
  await forbidden.body.cancel();
  const invalid = await publish(admin, Buffer.from('invalid'));
  assert.equal(invalid.status, 415);
  await invalid.body.cancel();
  assert.equal((await publish(admin)).status, 204);
  const duplicate = await publish(admin);
  assert.equal(duplicate.status, 409);
  await duplicate.body.cancel();

  const list = await request(prefix, { headers: student });
  const [item] = await list.json();
  assert.equal(item.status, 'accepted');
  assert.equal(item.pdfAvailable, true);
  const pdf = await request(download, { headers: student });
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers.get('content-type'), /^application\/pdf/);
  assert.equal(pdf.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Buffer.from(await pdf.arrayBuffer()), bytes);

  const foreign = await request(download, { headers: other });
  assert.equal(foreign.status, 404);
  await foreign.body.cancel();
});
