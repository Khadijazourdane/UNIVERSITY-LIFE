import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { request } from 'node:https';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadPostgresConfig } from '../src/config/env.js';
import { createPool } from '../src/db/pool.js';
import { createArgon2PasswordService } from '../src/modules/auth/auth.password.js';
import { removeCourseFile } from '../src/modules/teacher/course-files.js';

const host = '127.0.0.1';
const database = 'ul_soutenance_f038d956a7';
const user = 'ul_soutenance_app_f038d956a7';
const config = loadPostgresConfig();
if (config?.host !== host || config.port !== 55508 || config.database !== database || config.user !== user) {
  throw new Error('Le scénario exige la base métier locale autorisée et son rôle applicatif.');
}
if (!process.env.TLS_CERT_FILE || !process.env.TLS_KEY_FILE) {
  throw new Error('Renseignez les chemins du certificat et de la clé HTTPS locaux.');
}

const pdf = Buffer.from('%PDF-1.4\n% Fixture University Life\n%%EOF\n');
const post = 'POST';
const put = 'PUT';
const get = 'GET';

async function start(t) {
  const server = createServer().listen(0, host);
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  const ca = await readFile(process.env.TLS_CERT_FILE);
  const child = spawn(process.execPath, [fileURLToPath(new URL('../src/server.js', import.meta.url))], {
    env: {
      ...process.env, HOST: host, PORT: String(port), TRUST_PROXY_IP: '',
      AUTH_WEB_ORIGINS: '', AUTH_RECOVERY_WEB_ORIGIN: '', PUSH_REVISION_KEY: '', FIREBASE_PROJECT_ID: '',
    },
    windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
  });
  async function stop() {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const closed = once(child, 'close');
    child.kill();
    await closed;
  }
  t.after(stop);

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Express HTTPS ne répond pas.')), 8000);
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('close', () => {
      clearTimeout(timeout);
      reject(new Error('Express HTTPS s’est arrêté.'));
    });
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      if (chunk.includes('Serveur HTTPS')) {
        clearTimeout(timeout);
        resolve();
      }
    });
  });
  const call = (method, path, session, body) => new Promise((resolve, reject) => {
    const multipart = Buffer.isBuffer(body);
    const req = request({
      hostname: host, port, method, path, ca, agent: false,
      headers: {
        'X-Session-Transport': 'bearer',
        ...(session && { Authorization: `Bearer ${session}` }),
        ...(body && { 'Content-Type': multipart ? 'multipart/form-data; boundary=ul-fixture' : 'application/json' }),
      },
    }, async (res) => {
      try {
        const chunks = [];
        for await (const chunk of res) chunks.push(chunk);
        const bytes = Buffer.concat(chunks);
        const data = res.headers['content-type']?.startsWith('application/json') ? JSON.parse(bytes) : null;
        resolve({ status: res.statusCode, data, bytes });
      } catch (error) {
        reject(error);
      }
    });
    req.setTimeout(8000, () => req.destroy(new Error('Délai de la requête de recette dépassé.')));
    req.on('error', reject);
    req.end(!body || multipart ? body : JSON.stringify(body));
  });
  return { call, stop };
}

function form(fields = {}) {
  const parts = Object.entries(fields).map(([key, value]) =>
    `--ul-fixture\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`);
  parts.push('--ul-fixture\r\nContent-Disposition: form-data; name="file"; filename="recette.pdf"\r\nContent-Type: application/pdf\r\n\r\n');
  return Buffer.concat([Buffer.from(parts.join('')), pdf, Buffer.from('\r\n--ul-fixture--\r\n')]);
}

test('Express HTTPS et PostgreSQL · comptes temporaires, planning et interactions des trois rôles', async (t) => {
  const pool = createPool(config);
  const { rows: [identity] } = await pool.query(
    `SELECT current_database() AS db, current_user AS actor, inet_server_addr()::text AS host,
            inet_server_port() AS port, rolsuper, rolcreatedb, rolcreaterole
     FROM pg_roles WHERE rolname = current_user`,
  );
  try {
    assert.deepEqual(identity, { db: database, actor: user, host: '127.0.0.1/32', port: 55508,
      rolsuper: false, rolcreatedb: false, rolcreaterole: false });
  } catch (error) {
    await pool.end();
    throw error;
  }
  const nonce = randomUUID().replaceAll('-', '').slice(0, 14);
  const email = (role) => `verification.${role}.${nonce}@edu.uiz.ac.ma`;
  const emails = ['admin', 'prof', 'second-prof', 'etu', 'other', 'renamed', 'rollback'].map(email);
  const password = randomUUID();
  const title = `Recette ${nonce}`;
  const groupIds = [];
  const assignmentIds = [];
  let otherModuleId;
  t.after(async () => {
    try {
      for (const assignmentId of assignmentIds) {
        const { rows } = await pool.query('DELETE FROM cours WHERE id_affectation = $1 RETURNING fichier_pdf', [assignmentId]);
        for (const row of rows) await removeCourseFile(row.fichier_pdf);
        await pool.query('DELETE FROM emploi_du_temps WHERE id_affectation = $1', [assignmentId]);
        await pool.query('DELETE FROM seance WHERE id_affectation = $1', [assignmentId]);
        await pool.query('DELETE FROM affectation WHERE id_affectation = $1', [assignmentId]);
      }
      if (otherModuleId) await pool.query('DELETE FROM module WHERE id_module = $1', [otherModuleId]);
      await pool.query('DELETE FROM notification WHERE id_groupe = ANY($1::int[])', [groupIds]);
      await pool.query('DELETE FROM utilisateur WHERE email = ANY($1::text[])', [emails]);
      await pool.query('DELETE FROM groupe WHERE id_groupe = ANY($1::int[])', [groupIds]);
    } finally {
      await pool.end();
    }
  });
  const hash = await (await createArgon2PasswordService()).hash(password);
  await pool.query(
    `INSERT INTO utilisateur (nom, prenom, email, mot_de_passe, role)
     VALUES ('Fixture', 'Administrateur', $1, $2, 'admin')`, [email('admin'), hash],
  );
  const firstServer = await start(t);
  let call = firstServer.call;
  const check = async (status, method, route, session, body) => {
    const result = await call(method, route, session, body);
    assert.equal(result.status, status, `${method} ${route} (${result.data?.error?.code ?? ''})`);
    return result;
  };
  const login = (role, current = password, status = 200) =>
    check(status, post, '/api/auth/login', null, { email: email(role), password: current });
  const admin = (await login('admin')).data.accessToken;
  const { rows: [module] } = await pool.query(
    `SELECT m.id_module, m.id_filiere, m.id_semestre FROM module m JOIN semestre s USING (id_semestre)
     WHERE s.nom ILIKE '%S5%' OR s.nom ILIKE '%5%' ORDER BY m.id_module LIMIT 1`,
  );
  assert.ok(module, 'Le référentiel S5 doit déjà exister.');
  for (const suffix of ['a', 'b']) {
    const { data } = await check(201, post, '/api/admin/groupes', admin, {
      name: `${title} ${suffix}`, filiereId: module.id_filiere,
    });
    groupIds.push(data.id);
  }
  const [groupId, otherGroup] = groupIds;
  const account = (role, fields = {}) => ({
    firstName: 'Recette', lastName: 'Isolée', email: email(role), password, ...fields,
  });
  const teacher = (await check(201, post, '/api/admin/professeurs', admin, account('prof'))).data;
  const otherTeacher = (await check(201, post, '/api/admin/professeurs', admin, account('second-prof'))).data;
  const [first, second] = await Promise.all([
    call(post, '/api/admin/etudiants', admin, account('etu', { groupId })),
    call(post, '/api/admin/etudiants', admin, account('etu', { groupId })),
  ]);
  assert.deepEqual([first.status, second.status].sort(), [201, 409]);
  const student = first.data.id ? first.data : second.data;
  const other = (await check(201, post, '/api/admin/etudiants', admin, account('other', { groupId: otherGroup }))).data;
  await check(400, post, '/api/admin/etudiants', admin, account('rollback', { groupId: 2147483647 }));
  const rollback = await pool.query('SELECT 1 FROM utilisateur WHERE email = $1', [email('rollback')]);
  assert.equal(rollback.rowCount, 0);

  const changedPasswords = new Map();
  async function firstLogin(role, protectedRoute) {
    const { data: initial } = await login(role);
    assert.equal(initial.passwordChangeRequired, true);
    await check(403, get, protectedRoute, initial.accessToken);
    const newPassword = randomUUID();
    changedPasswords.set(role, newPassword);
    await check(204, post, '/api/auth/change-password', initial.accessToken, { currentPassword: password, newPassword });
    await check(401, get, '/api/auth/me', initial.accessToken);
    await login(role, password, 401);
    const { data } = await login(role, newPassword);
    assert.equal(Boolean(data.passwordChangeRequired), false);
    await check(200, get, protectedRoute, data.accessToken);
    return data.accessToken;
  }
  const profSession = await firstLogin('prof', '/api/teacher/modules');
  const studentSession = await firstLogin('etu', '/api/student/timetable');
  const otherSession = await firstLogin('other', '/api/student/timetable');
  const teacherUpdate = await check(200, put, `/api/admin/professeurs/${teacher.id}`, admin, {
    firstName: 'Recette', lastName: 'Rectifiée', email: email('prof'), speciality: 'Informatique',
  });
  assert.equal(teacherUpdate.data.speciality, 'Informatique');
  await check(200, get, '/api/auth/me', profSession);
  await check(403, get, '/api/admin/seances', studentSession);
  async function createAssignment(teacherId, groupId, moduleId = module.id_module) {
    const { data } = await check(201, post, '/api/admin/affectations', admin, {
      teacherId, moduleId, groupId,
    });
    assignmentIds.push(data.id);
    return data.id;
  }
  const assignmentId = await createAssignment(teacher.id, groupId);
  const assignment = { teacherId: teacher.id, moduleId: module.id_module, groupId };
  await check(409, post, '/api/admin/affectations', admin, assignment);
  await check(400, post, '/api/admin/affectations', admin, { ...assignment, groupId: 2147483647 });
  const assignmentPath = '/api/admin/affectations/' + assignmentId;
  const { data: edited } = await check(200, put, assignmentPath, admin, { ...assignment, groupId: otherGroup });
  assert.equal(edited.groupId, otherGroup);
  const { data: restored } = await check(200, put, assignmentPath, admin, assignment);
  assert.deepEqual({ teacherId: restored.teacherId, moduleId: restored.moduleId, groupId: restored.groupId }, assignment);
  const { data: assignments } = await check(200, get, '/api/admin/affectations', admin);
  assert.equal(assignments.find(({ id }) => id === assignmentId).groupId, groupId);
  const { data: dashboard } = await check(200, get, '/api/admin/dashboard', admin);
  assert.deepEqual(Object.keys(dashboard).sort(), ['filieres', 'groups', 'modules', 'pendingAttestations', 'students', 'teachers']);
  assert.ok(Object.values(dashboard).every((count) => Number.isInteger(count) && count >= 0));
  await check(403, get, '/api/admin/dashboard', profSession);
  await check(403, get, '/api/admin/dashboard', studentSession);
  await check(401, get, '/api/admin/dashboard');

  async function planningNotificationCount() {
    const { rows: [result] } = await pool.query(
      `SELECT count(*)::int AS count FROM notification n
       JOIN utilisateur u ON u.id_utilisateur = n.id_utilisateur
       WHERE u.email = ANY($1::text[]) AND n.titre = 'Planning mis à jour'`, [emails],
    );
    return result.count;
  }

  const slot = { date: '2030-12-09', startTime: '08:00', endTime: '09:00', room: title,
    teacherId: teacher.id, groupId, assignmentId };
  await check(400, post, '/api/admin/seances', admin, { ...slot, groupId: otherGroup });
  const { data: session } = await check(201, post, '/api/admin/seances', admin, slot);
  const afterCreation = await planningNotificationCount();
  assert.ok(afterCreation > 0);
  assert.equal((await check(201, post, '/api/admin/seances', admin, slot)).data.id, session.id);
  assert.equal(await planningNotificationCount(), afterCreation);
  assert.ok((await check(200, get, '/api/admin/seances', admin)).data.some((item) => item.id === session.id));
  await check(200, put, `/api/admin/seances/${session.id}`, admin, { ...slot, endTime: '09:30' });
  const { data: otherModule } = await check(201, post, '/api/admin/modules', admin, {
    code: `R${nonce}`, name: `${title} conflit de planning`,
    filiereId: module.id_filiere, semesterId: module.id_semestre,
  });
  otherModuleId = otherModule.id;
  const teacherClash = { ...slot, room: `${title} P`, groupId: otherGroup,
    assignmentId: await createAssignment(teacher.id, otherGroup, otherModuleId) };
  const groupClash = { ...slot, room: `${title} G`, teacherId: otherTeacher.id,
    assignmentId: await createAssignment(otherTeacher.id, groupId) };
  const independent = { ...slot, teacherId: otherTeacher.id, groupId: otherGroup,
    assignmentId: await createAssignment(otherTeacher.id, otherGroup) };
  await pool.query('UPDATE seance SET salle = $2 WHERE id_seance = $1', [session.id, ' ' + title + ' ']);
  const roomsClash = { ...independent, room: ' ' + title.toLowerCase() + ' ' };
  const intersections = [['professeur', teacherClash], ['groupe', groupClash], ['salle', roomsClash]];
  const beforeDatedRefusals = await planningNotificationCount();
  for (const [, candidate] of intersections) {
    const { data } = await check(409, post, '/api/admin/seances', admin, candidate);
    assert.equal(data.code, 'PLANNING_CONFLICT');
  }
  assert.equal(await planningNotificationCount(), beforeDatedRefusals);
  await pool.query('UPDATE seance SET salle = $2 WHERE id_seance = $1', [session.id, title]);
  const { data: parallel } = await check(201, post, '/api/admin/seances', admin,
    { ...independent, room: `${title} I` });
  const beforeDatedEdit = await planningNotificationCount();
  const { data: rejectedEdit } = await check(409, put, `/api/admin/seances/${parallel.id}`, admin, roomsClash);
  assert.equal(rejectedEdit.code, 'PLANNING_CONFLICT');
  assert.equal(await planningNotificationCount(), beforeDatedEdit);
  await check(201, post, '/api/admin/seances', admin, { ...slot, startTime: '09:30', endTime: '10:00' });
  const attendance = `/api/teacher/sessions/${session.id}/attendance`;
  await check(200, post, attendance, profSession, { records: [{ studentId: student.id, isPresent: false }] });
  assert.equal((await check(200, get, '/api/student/absences', studentSession)).data.length, 1);
  assert.deepEqual((await check(200, get, '/api/student/absences', otherSession)).data, []);
  const afterAttendance = await planningNotificationCount();
  const attendanceSlot = { ...slot, room: ' ' + title + ' ', endTime: '09:30' };
  await check(200, put, `/api/admin/seances/${session.id}`, admin, { ...attendanceSlot, room: title });
  const { data: attendanceEdit } = await check(409, put, `/api/admin/seances/${session.id}`, admin,
    { ...attendanceSlot, room: title + ' P' });
  assert.equal(attendanceEdit.code, 'PLANNING_HAS_ATTENDANCE');
  await check(409, 'DELETE', `/api/admin/seances/${session.id}`, admin);
  assert.equal(await planningNotificationCount(), afterAttendance);

  const weeklySlot = { ...slot, day: 'Lundi' };
  const { data: weekly } = await check(201, post, '/api/admin/emplois-du-temps', admin, weeklySlot);
  const afterWeeklyCreation = await planningNotificationCount();
  assert.equal((await check(201, post, '/api/admin/emplois-du-temps', admin, weeklySlot)).data.id, weekly.id);
  for (const [, candidate] of intersections) {
    const { data } = await check(409, post, '/api/admin/emplois-du-temps', admin, { ...candidate, day: 'Lundi' });
    assert.equal(data.code, 'PLANNING_CONFLICT');
  }
  assert.equal(await planningNotificationCount(), afterWeeklyCreation);
  const { data: adjacent } = await check(201, post, '/api/admin/emplois-du-temps', admin,
    { ...weeklySlot, startTime: '09:00', endTime: '10:00' });
  const beforeWeeklyEdit = await planningNotificationCount();
  const { data: rejectedWeeklyEdit } = await check(409, put, `/api/admin/emplois-du-temps/${adjacent.id}`, admin, weeklySlot);
  assert.equal(rejectedWeeklyEdit.code, 'PLANNING_CONFLICT');
  assert.equal(await planningNotificationCount(), beforeWeeklyEdit);

  const calendars = [
    { path: '/api/admin/seances', field: 'date', values: ['2030-12-10', '2030-12-11', '2030-12-12'] },
    { path: '/api/admin/emplois-du-temps', field: 'day', values: ['Mardi', 'Mercredi', 'Jeudi'] },
  ];
  for (const { path, field, values } of calendars) {
    for (const [index, [resource, candidate]] of intersections.entries()) {
      await t.test('collision concurrente ' + field + ' / ' + resource, async () => {
        const timing = { [field]: values[index] };
        const responses = await Promise.all([
          call(post, path, admin, { ...slot, ...timing }),
          call(post, path, admin, { ...candidate, ...timing }),
        ]);
        assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 409]);
        assert.equal(responses.find(({ status }) => status === 409).data.code, 'PLANNING_CONFLICT');
      });
    }
  }
  await check(200, put, `/api/admin/emplois-du-temps/${weekly.id}`, admin, { ...slot, day: 'Lundi', room: `${title} bis` });
  assert.ok((await check(200, get, '/api/admin/emplois-du-temps', admin)).data.some((item) => item.id === weekly.id));
  assert.ok((await check(200, get, '/api/student/timetable', studentSession)).data.some((item) => Object.values(item).includes(`${title} bis`)));
  assert.ok(!(await check(200, get, '/api/student/timetable', otherSession)).data.some((item) => Object.values(item).includes(`${title} bis`)));

  const grades = `/api/teacher/modules/${module.id_module}/grades`;
  await check(403, post, grades, profSession, { grades: [{ studentId: other.id, type: 'ds', value: 15 }] });
  await check(200, post, grades, profSession, { grades: [{ studentId: student.id, type: 'ds', value: 15 }] });
  assert.deepEqual((await check(200, get, '/api/student/grades', studentSession)).data, []);
  const publications = await Promise.all([call(post, `${grades}/publish`, profSession, {}),
    call(post, `${grades}/publish`, profSession, {})]);
  assert.equal(publications.filter((result) => result.status === 200).length, 1);
  assert.equal((await check(200, get, '/api/student/grades', studentSession)).data.length, 1);
  const { data: course } = await check(201, post, '/api/teacher/courses', profSession, form({ title, assignmentId }));
  assert.deepEqual((await check(200, get, `/api/student/courses/${course.id_cours}/pdf`, studentSession)).bytes, pdf);
  await check(404, get, `/api/student/courses/${course.id_cours}/pdf`, otherSession);
  const { data: attestation } = await check(201, post, '/api/student/attestations', studentSession, { type: 'Attestation de scolarité' });
  const issue = `/api/admin/attestations/${attestation.id}/pdf`;
  const accepted = await Promise.all([call(post, issue, admin, form()), call(post, issue, admin, form())]);
  assert.deepEqual(accepted.map((result) => result.status).sort(), [204, 409]);
  assert.deepEqual((await check(200, get, `/api/student/attestations/${attestation.id}/pdf`, studentSession)).bytes, pdf);
  await check(404, get, `/api/student/attestations/${attestation.id}/pdf`, otherSession);
  await check(204, post, '/api/admin/notifications', admin, { groupId, title, message: 'Annonce de recette' });
  const notices = (await check(200, get, '/api/student/notifications', studentSession)).data;
  const outside = (await check(200, get, '/api/student/notifications', otherSession)).data;
  for (const subject of ['Notes publiées', 'Nouveau support de cours', 'Attestation disponible', title]) {
    const matches = (entries) => entries.filter((entry) => entry.title === subject).length;
    assert.equal(matches(notices), 1, subject);
    assert.equal(matches(outside), 0, subject);
  }
  await check(204, post, '/api/auth/logout', studentSession, {});
  await check(401, get, '/api/student/notifications', studentSession);
  const digest = randomUUID().replaceAll('-', '').repeat(2);
  await pool.query(
    `INSERT INTO reinitialisation_mdp (id_utilisateur, empreinte_jeton, date_expiration)
     SELECT id_utilisateur, $1, CURRENT_TIMESTAMP + INTERVAL '10 minutes'
     FROM utilisateur WHERE email = $2`, [digest, email('other')],
  );
  await check(200, put, `/api/admin/etudiants/${other.id}`, admin, {
    firstName: 'Recette', lastName: 'Rectifiée', email: email('renamed'), groupId: otherGroup,
  });
  await check(401, get, '/api/auth/me', otherSession);
  const { rows: [revocation] } = await pool.query(
    'SELECT date_revocation IS NOT NULL AS revoked FROM reinitialisation_mdp WHERE empreinte_jeton = $1', [digest],
  );
  assert.ok(revocation.revoked);

  await firstServer.stop();
  call = (await start(t)).call;
  await check(401, get, '/api/auth/me', profSession);
  const renewed = (await login('etu', changedPasswords.get('etu'))).data.accessToken;
  assert.equal((await check(200, get, '/api/student/grades', renewed)).data.length, 1);
  assert.deepEqual((await check(200, get, `/api/student/courses/${course.id_cours}/pdf`, renewed)).bytes, pdf);
  assert.deepEqual((await check(200, get, `/api/student/attestations/${attestation.id}/pdf`, renewed)).bytes, pdf);
  assert.ok((await check(200, get, '/api/student/notifications', renewed)).data.some((entry) => entry.title === title));
});
