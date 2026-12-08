import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createTeacherRepository } from '../src/modules/teacher/teacher.repository.js';

// Faux pool : mémorise les requêtes et répond « une ligne » à toutes.
function createPool({ failOnStudent = false } = {}) {
  const queries = [];
  const client = {
    async query(sql, params) {
      const text = sql.replace(/\s+/g, ' ').trim();
      queries.push({ text, params });

      if (text.includes('FROM etudiant') && failOnStudent) {
        return { rowCount: 0, rows: [] };
      }

      return { rowCount: 1, rows: [{ id_seance: 9, id_groupe: 2 }] };
    },
    release() { queries.push({ text: 'RELEASE' }); },
  };

  return { queries, async connect() { return client; } };
}

const records = [
  { studentId: 4, isPresent: true },
  { studentId: 5, isPresent: false },
];

test('saveAttendance marque la séance « appel fait » avant le COMMIT', async () => {
  const pool = createPool();
  await createTeacherRepository(pool).saveAttendance(3, 9, records);

  const texts = pool.queries.map((query) => query.text);
  const mark = texts.findIndex((text) => text.includes('appel_enregistre_le'));
  const commit = texts.indexOf('COMMIT');

  assert.ok(mark > 0, 'la séance doit être marquée');
  assert.ok(commit > mark, 'le marquage précède le COMMIT');
  assert.deepEqual(pool.queries[mark].params, [9]);
  assert.ok(!texts.includes('ROLLBACK'));
});

test('saveAttendance : un étudiant hors groupe annule tout, sans marquer l’appel', async () => {
  const pool = createPool({ failOnStudent: true });

  await assert.rejects(
    createTeacherRepository(pool).saveAttendance(3, 9, records),
    /STUDENT_NOT_ASSIGNED/,
  );

  const texts = pool.queries.map((query) => query.text);
  assert.ok(texts.includes('ROLLBACK'));
  assert.ok(!texts.includes('COMMIT'));
  assert.ok(!texts.some((text) => text.includes('appel_enregistre_le')));
  assert.equal(texts.at(-1), 'RELEASE');
});

test('une absence déjà justifiée n’est jamais réécrite : insertion seulement si absente', async () => {
  const pool = createPool();
  await createTeacherRepository(pool).saveAttendance(3, 9, [
    { studentId: 5, isPresent: false },
  ]);

  const insert = pool.queries.find((query) => query.text.startsWith('INSERT INTO absence'));
  assert.ok(insert.text.includes('WHERE NOT EXISTS'));
  assert.ok(!pool.queries.some((query) => query.text.includes('SET justifiee')));
});