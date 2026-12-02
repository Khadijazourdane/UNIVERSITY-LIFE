import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createAdminService } from '../src/modules/admin/admin.service.js';

// Faux dépôt : enregistre les appels reçus.
function createFakeRepository(overrides = {}) {
  const calls = [];
  const record = (name, result) => async (...args) => {
    calls.push([name, ...args]);
    return result;
  };
  return {
    calls,
    createFiliere: record('createFiliere', { id: 1 }),
    updateFiliere: record('updateFiliere', { id: 1 }),
    deleteFiliere: record('deleteFiliere', true),
    createSemestre: record('createSemestre', { id: 1 }),
    createModule: record('createModule', { id: 1 }),
    createGroupe: record('createGroupe', { id: 1 }),
    createAffectation: record('createAffectation', { id: 1 }),
    setStudentGroup: record('setStudentGroup', true),
    ...overrides,
  };
}

async function rejectsWith(promise, code) {
  await assert.rejects(promise, (error) => error.message === code);
}

test('filière : le nom est nettoyé et obligatoire', async () => {
  const repository = createFakeRepository();
  const service = createAdminService(repository);

  await service.createFiliere({ name: '  Informatique  ', description: 'Test' });
  assert.deepEqual(repository.calls[0], [
    'createFiliere',
    { name: 'Informatique', description: 'Test' },
  ]);

  await rejectsWith(service.createFiliere({ name: '   ' }), 'INVALID_FILIERE');
  await rejectsWith(service.createFiliere({}), 'INVALID_FILIERE');
  await rejectsWith(service.createFiliere(undefined), 'INVALID_FILIERE');
});

test('identifiants : le texte numérique de Flutter est accepté, le reste refusé', async () => {
  const repository = createFakeRepository();
  const service = createAdminService(repository);

  await service.updateFiliere('3', { name: 'Réseaux' });
  assert.equal(repository.calls[0][1], 3);

  for (const id of ['abc', '0', '-1', '1.5', '99999999999']) {
    await rejectsWith(service.deleteFiliere(id), 'INVALID_ID');
  }
});

test('élément absent : NOT_FOUND', async () => {
  const service = createAdminService(
    createFakeRepository({ deleteFiliere: async () => false }),
  );
  await rejectsWith(service.deleteFiliere('9'), 'NOT_FOUND');
});

test('semestre : dates réelles et fin après le début', async () => {
  const repository = createFakeRepository();
  const service = createAdminService(repository);

  await service.createSemestre({
    name: 'Semestre 1', startDate: '2026-09-15', endDate: '2027-01-31',
  });
  assert.equal(repository.calls.length, 1);

  const invalid = [
    { name: 'S', startDate: '2027-01-31', endDate: '2026-09-15' },
    { name: 'S', startDate: '2026-09-15', endDate: '2026-09-15' },
    { name: 'S', startDate: '2026-02-30', endDate: '2026-06-01' },
    { name: 'S', startDate: '15/09/2026', endDate: '2027-01-31' },
    { name: '', startDate: '2026-09-15', endDate: '2027-01-31' },
  ];
  for (const body of invalid) {
    await rejectsWith(service.createSemestre(body), 'INVALID_SEMESTRE');
  }
  assert.equal(repository.calls.length, 1);
});

test('module : code, filière et semestre obligatoires', async () => {
  const repository = createFakeRepository();
  const service = createAdminService(repository);

  await service.createModule({
    name: 'Bases de données', code: 'BD101', filiereId: '1', semesterId: 2,
  });
  assert.deepEqual(repository.calls[0][1], {
    name: 'Bases de données', code: 'BD101', filiereId: 1, semesterId: 2,
  });

  await rejectsWith(
    service.createModule({ name: 'BD', code: '', filiereId: 1, semesterId: 1 }),
    'INVALID_MODULE',
  );
  await rejectsWith(
    service.createModule({ name: 'BD', code: 'BD1', filiereId: 1 }),
    'INVALID_MODULE',
  );
});

test('groupe : nom et filière obligatoires', async () => {
  const service = createAdminService(createFakeRepository());
  await service.createGroupe({ name: 'G1', filiereId: '1' });
  await rejectsWith(service.createGroupe({ name: 'G1' }), 'INVALID_GROUPE');
  await rejectsWith(service.createGroupe({ filiereId: 1 }), 'INVALID_GROUPE');
});

test('affectation : professeur, module et groupe obligatoires', async () => {
  const repository = createFakeRepository();
  const service = createAdminService(repository);

  await service.createAffectation({ teacherId: '2', moduleId: '3', groupId: '4' });
  assert.deepEqual(repository.calls[0][1], { teacherId: 2, moduleId: 3, groupId: 4 });

  // Flutter n'envoie pas encore groupId : la requête est refusée proprement.
  await rejectsWith(
    service.createAffectation({ teacherId: '2', moduleId: '3' }),
    'INVALID_ASSIGNMENT',
  );
});

test('étudiant : groupe vide ou null retire le groupe, valeur invalide refusée', async () => {
  const repository = createFakeRepository();
  const service = createAdminService(repository);

  await service.setStudentGroup('5', { groupId: '2' });
  await service.setStudentGroup('5', { groupId: null });
  await service.setStudentGroup('5', { groupId: '' });
  assert.deepEqual(repository.calls.map((call) => call[2]), [2, null, null]);

  await rejectsWith(service.setStudentGroup('5', { groupId: 'abc' }), 'INVALID_GROUPE');
  await rejectsWith(service.setStudentGroup('x', { groupId: '1' }), 'INVALID_ID');
});
