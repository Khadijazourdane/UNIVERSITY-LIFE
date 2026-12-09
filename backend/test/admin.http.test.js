import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { test } from 'node:test';

import { createApp } from '../src/app.js';
import { AuthError } from '../src/middleware/error-handler.js';
import {
  createArgon2PasswordService,
} from '../src/modules/auth/auth.password.js';

// Faux service d'authentification : « admin », « prof » ou « etu ».
const authService = {
  async me(token) {
    if (token === 'admin') return { user: { id_utilisateur: 1, role: 'admin' } };
    if (token === 'prof') return { user: { id_utilisateur: 7, role: 'professeur' } };
    if (token === 'etu') return { user: { id_utilisateur: 9, role: 'etudiant' } };
    throw new AuthError('SESSION_INVALID');
  },
};

function createFakeRepository(overrides = {}) {
  return {
    async getFilieres() { return [{ id: 1, name: 'Informatique', description: '' }]; },
    async createFiliere(data) { return { id: 2, ...data }; },
    async deleteFiliere() { return true; },
    async createAffectation() { return { id: 1 }; },
    async getDashboard() {
      return { students: 3, teachers: 2, filieres: 3, groups: 3, modules: 12, pendingAttestations: 1 };
    },
    ...overrides,
  };
}

async function start(t, repository, passwords) {
  const server = createApp({
    authService,
    adminRepository: repository,
    passwords,
    trustProxyIp: '127.0.0.1',
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const { port } = server.address();

  // node:http et non fetch : voir teacher.http.test.js.
  return (path, { method = 'GET', token = 'admin', body } = {}) => {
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
          resolve({
            status: response.statusCode,
            json: async () => JSON.parse(text),
          });
        });
      });
      request.on('error', reject);
      request.end(payload);
    });
  };
}

test('sans session, /api/admin répond 401', async (t) => {
  const call = await start(t, createFakeRepository());
  assert.equal((await call('/api/admin/filieres', { token: null })).status, 401);
});

test('un étudiant ou un professeur ne peut pas utiliser /api/admin (403)', async (t) => {
  const call = await start(t, createFakeRepository());
  assert.equal((await call('/api/admin/filieres', { token: 'etu' })).status, 403);
  assert.equal((await call('/api/admin/filieres', { token: 'prof' })).status, 403);
});

test('GET /filieres renvoie la liste pour un administrateur', async (t) => {
  const call = await start(t, createFakeRepository());
  const response = await call('/api/admin/filieres');
  assert.equal(response.status, 200);
  assert.equal((await response.json())[0].name, 'Informatique');
});

test('POST /filieres : 201 si valide, 400 si le nom est vide', async (t) => {
  const call = await start(t, createFakeRepository());

  const created = await call('/api/admin/filieres', {
    method: 'POST', body: { name: 'Réseaux', description: '' },
  });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).name, 'Réseaux');

  const invalid = await call('/api/admin/filieres', {
    method: 'POST', body: { name: ' ' },
  });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).code, 'INVALID_FILIERE');
});

test('DELETE : 204, 400 si l’identifiant est invalide, 409 si l’élément est utilisé', async (t) => {
  const used = createFakeRepository({
    async deleteFiliere() { throw new Error('IN_USE'); },
  });
  const call = await start(t, used);

  assert.equal((await call('/api/admin/filieres/abc', { method: 'DELETE' })).status, 400);
  assert.equal((await call('/api/admin/filieres/1', { method: 'DELETE' })).status, 409);
});

test('affectation sans groupId : 400', async (t) => {
  const call = await start(t, createFakeRepository());
  const response = await call('/api/admin/affectations', {
    method: 'POST', body: { teacherId: '1', moduleId: '1' },
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 'INVALID_ASSIGNMENT');
});

const validAccount = {
  firstName: 'Test',
  lastName: 'University',
  email: 'test.account@edu.uiz.ac.ma',
  password: 'Test-Initial-2026!',
};

// Test 1 : création d'un étudiant
test('POST etudiants : création avec hash Argon2id', async (t) => {
  const passwords = await createArgon2PasswordService();
  let received;

  const repository = createFakeRepository({
    async createAccount(data) {
      received = data;

      return {
        id: 10,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        groupId: data.groupId,
      };
    },
  });

  const call = await start(t, repository, passwords);

  const response = await call('/api/admin/etudiants', {
    method: 'POST',
    body: {
      ...validAccount,
      groupId: '2',
    },
  });

  assert.equal(response.status, 201);
  assert.equal(received.role, 'etudiant');
  assert.equal(received.groupId, 2);
  assert.equal(received.password, undefined);

  assert.match(received.passwordHash, /^\$argon2id\$/);

  assert.equal(
  await passwords.verify(
    validAccount.password,
    received.passwordHash,
  ),
  true,
);

  const result = await response.json();

  assert.equal(result.id, 10);
  assert.equal(result.email, validAccount.email);
  assert.equal(result.password, undefined);
  assert.equal(result.passwordHash, undefined);
  assert.equal(result.mot_de_passe, undefined);
});

// Test 2 : création d'un professeur
test('POST professeurs : création du bon rôle', async (t) => {
  const passwords = await createArgon2PasswordService();
  let received;

  const repository = createFakeRepository({
    async createAccount(data) {
      received = data;

      return {
        id: 11,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        speciality: data.speciality,
      };
    },
  });

  const call = await start(t, repository, passwords);

  const response = await call('/api/admin/professeurs', {
    method: 'POST',
    body: {
      ...validAccount,
      speciality: 'Informatique',
    },
  });

  assert.equal(response.status, 201);
  assert.equal(received.role, 'professeur');
  assert.equal(received.speciality, 'Informatique');
  assert.match(received.passwordHash, /^\$argon2id\$/);
});

// Test 3 : email non académique
test('POST comptes : email non académique refusé', async (t) => {
  const call = await start(t, createFakeRepository());

  for (const path of ['etudiants', 'professeurs']) {
    const response = await call(`/api/admin/${path}`, {
      method: 'POST',
      body: {
        ...validAccount,
        email: 'test@example.com',
      },
    });

    assert.equal(response.status, 400);
  }
});

// Test 4 : mot de passe trop court
test('POST comptes : mot de passe trop court refusé', async (t) => {
  const call = await start(t, createFakeRepository());

  for (const path of ['etudiants', 'professeurs']) {
    const response = await call(`/api/admin/${path}`, {
      method: 'POST',
      body: {
        ...validAccount,
        password: 'abc',
      },
    });

    assert.equal(response.status, 422);

    assert.equal(
      (await response.json()).code,
      'INVALID_ACCOUNT_PASSWORD',
    );
  }
});

// Test 5 : contrôle des permissions
test('POST comptes : accès réservé à admin', async (t) => {
  const call = await start(t, createFakeRepository());

  for (const path of ['etudiants', 'professeurs']) {
    for (const [token, status] of [
      [null, 401],
      ['etu', 403],
      ['prof', 403],
    ]) {
      const response = await call(`/api/admin/${path}`, {
        method: 'POST',
        token,
        body: validAccount,
      });

      assert.equal(response.status, status);
    }
  }
});

// Test 6 : email déjà utilisé
test('POST comptes : email déjà utilisé donne 409', async (t) => {
  const passwords = await createArgon2PasswordService();

  const repository = createFakeRepository({
    async createAccount() {
      throw new Error('DUPLICATE');
    },
  });

  const call = await start(t, repository, passwords);

  const response = await call('/api/admin/etudiants', {
    method: 'POST',
    body: validAccount,
  });

  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, 'DUPLICATE');
});

// Test 7 : groupe inexistant
test('POST etudiants : groupe inexistant donne 400', async (t) => {
  const passwords = await createArgon2PasswordService();

  const repository = createFakeRepository({
    async createAccount() {
      throw new Error('REFERENCE_NOT_FOUND');
    },
  });

  const call = await start(t, repository, passwords);

  const response = await call('/api/admin/etudiants', {
    method: 'POST',
    body: {
      ...validAccount,
      groupId: '999999',
    },
  });

  assert.equal(response.status, 400);

  assert.equal(
    (await response.json()).code,
    'REFERENCE_NOT_FOUND',
  );
});

// Test 8 : identifiant de groupe invalide
test('POST etudiants : groupe invalide refusé', async (t) => {
  const call = await start(t, createFakeRepository());

  const response = await call('/api/admin/etudiants', {
    method: 'POST',
    body: {
      ...validAccount,
      groupId: 'abc',
    },
  });

  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 'INVALID_GROUPE');
});

test('GET /dashboard renvoie les compteurs à l’administrateur seulement', async (t) => {
  const call = await start(t, createFakeRepository());

  const response = await call('/api/admin/dashboard');
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.students, 3);
  assert.equal(data.pendingAttestations, 1);

  assert.equal((await call('/api/admin/dashboard', { token: 'etu' })).status, 403);
  assert.equal((await call('/api/admin/dashboard', { token: null })).status, 401);
});