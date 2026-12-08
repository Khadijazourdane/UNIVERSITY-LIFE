import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { after, test } from 'node:test';

import { fixtureAccounts, isLocalPostgres, TEST_DATABASE, TEST_ROLE } from './auth-fixture.js';
import { createApp } from '../src/app.js';
import { loadPostgresConfig } from '../src/config/env.js';
import { createPool } from '../src/db/pool.js';
import { createArgon2PasswordService } from '../src/modules/auth/auth.password.js';
import { createPostgresAuthRepository } from '../src/modules/auth/auth.repository.js';
import { createAuthService } from '../src/modules/auth/auth.service.js';
import { createSessionStore } from '../src/modules/auth/auth.session-store.js';
import { createPostgresPasswordRecoveryRepository } from '../src/modules/auth/password-recovery.repository.js';
import { createPasswordRecoveryService } from '../src/modules/auth/password-recovery.service.js';

const config = loadPostgresConfig();
if (!isLocalPostgres(config) || config.database !== TEST_DATABASE || config.user !== TEST_ROLE) {
  throw new Error('Ces tests utilisent uniquement la base Auth locale et son rôle applicatif dédié.');
}
const [account] = fixtureAccounts(process.env, { temporary: true });
const pool = createPool(config);
const passwords = await createArgon2PasswordService();
const sessions = createSessionStore();
const authRepository = createPostgresAuthRepository(pool);
const repository = createPostgresPasswordRecoveryRepository(pool);
const authService = createAuthService({ repository: authRepository, passwords, sessions });
after(() => pool.end());

function fingerprint(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function startApp(t, mailer) {
  const webOrigin = 'https://fixture.example';
  const recoveryService = mailer && createPasswordRecoveryService({ repository, passwords, sessions, mailer, webOrigin });
  const app = createApp({ authService, recoveryService, webOrigins: [webOrigin], trustProxyIp: '127.0.0.1' });
  const server = createServer(app).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/auth`;
  return (action, body, headers = {}) => fetch(`${base}/${action}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'X-Forwarded-Proto': 'https',
      'X-Session-Transport': 'cookie',
      Origin: webOrigin,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
}

async function until(predicate) {
  const timeout = Date.now() + 5000;
  while (Date.now() < timeout) {
    if (await predicate()) return;
    await delay(20);
  }
  assert.fail('Opération asynchrone de la fixture non observée.');
}

test('demandes neutres, émission et consommation concurrentes, puis révocation de sessions', async (t) => {
  const delivered = [];
  const call = await startApp(t, { async sendPasswordRecovery(message) { delivered.push(message); } });
  const login = (password = account.password) => call('login', { email: account.email, password });
  const request = (email) => call('password-recovery/request', { email });
  const reset = (token, newPassword) => call('password-recovery/reset', { token, newPassword });
  const original = await authRepository.findById(account.id);
  const updatedPassword = randomBytes(24).toString('base64url');
  const digests = [];

  try {
    await repository.verifySchema();
    assert.equal(original.passwordChangeRequired, true);
    const logins = await Promise.all([login(), login()]);
    const sessionTokens = [];
    const cookies = [];
    for (const response of logins) {
      assert.equal(response.status, 200);
      const [cookie] = response.headers.get('set-cookie').split(';');
      cookies.push(cookie);
      sessionTokens.push(cookie.split('=')[1]);
    }

    const absent = `absent-${randomBytes(8).toString('hex')}@edu.uiz.ac.ma`;
    const submissions = await Promise.all([request(account.email.toUpperCase()), request(account.email), request(absent)]);
    const responses = await Promise.all(submissions.map(async (response) => [response.status, await response.json()]));
    assert.equal(responses[0][0], 202);
    assert.deepEqual(responses[0], responses[1]);
    assert.deepEqual(responses[0], responses[2]);
    await until(() => delivered.length === 2);
    const tokens = [];
    for (const { to, url } of delivered) {
      const link = new URL(url);
      assert.equal(to, account.email);
      assert.equal(link.origin, 'https://fixture.example');
      assert.equal(link.search, '');
      const token = /^#\/reset-password\?token=([A-Za-z0-9_-]{43})$/.exec(link.hash)?.[1];
      assert.equal(Buffer.from(token, 'base64url').length, 32);
      tokens.push(token);
      digests.push(fingerprint(token));
    }

    const { rows } = await pool.query(
      `SELECT empreinte_jeton, date_revocation IS NULL AS active,
         date_expiration - date_creation = INTERVAL '15 minutes' AS lifetime
       FROM public.reinitialisation_mdp WHERE empreinte_jeton = ANY($1::char(64)[])`,
      [digests],
    );
    assert.equal(rows.length, 2);
    assert.ok(rows.every((row) => row.lifetime));
    assert.equal(rows.filter((row) => row.active).length, 1);
    const active = tokens.find((token) => rows.some((row) => row.active && row.empreinte_jeton === fingerprint(token)));
    const revoked = tokens.find((token) => token !== active);
    const rejected = await reset(revoked, updatedPassword);
    assert.equal(rejected.status, 400);
    assert.equal((await rejected.json()).error.code, 'INVALID_RESET_TOKEN');
    assert.equal((await reset(active, 'court')).status, 422);

    await assert.rejects(repository.consume(account.id, fingerprint(active), 'x'.repeat(256)));
    assert.equal(await repository.findActiveUser(fingerprint(active)), account.id);
    const changes = await Promise.all([reset(active, updatedPassword), reset(active, updatedPassword)]);
    assert.deepEqual(changes.map((response) => response.status).sort(), [204, 400]);
    const updated = await authRepository.findById(account.id);
    assert.equal(updated.passwordChangeRequired, false);
    assert.ok(await passwords.verify(updatedPassword, updated.mot_de_passe));
    assert.equal(await repository.findActiveUser(fingerprint(active)), null);
    assert.equal(sessions.get(sessionTokens[0]), undefined);
    assert.equal(sessions.get(sessionTokens[1]), undefined);
    for (const cookie of cookies) {
      assert.equal((await call('me', null, { Cookie: cookie })).status, 401);
    }
    assert.equal((await login()).status, 401);
    assert.equal((await login(updatedPassword)).status, 200);
    assert.equal((await reset(active, updatedPassword)).status, 400);

    const third = await request(account.email);
    assert.equal(third.status, 202);
    await until(() => delivered.length === 3);
    const fourth = await request(account.email.toUpperCase());
    assert.equal(fourth.status, 429);
    assert.ok(fourth.headers.has('retry-after'));
  } finally {
    sessions.revokeUser(account.id);
    await pool.query(
      'UPDATE public.utilisateur SET mot_de_passe = $2, changement_mdp_requis = TRUE WHERE id_utilisateur = $1',
      [account.id, original.mot_de_passe],
    );
    await pool.query(
      `UPDATE public.reinitialisation_mdp SET date_revocation = clock_timestamp()
       WHERE id_utilisateur = $1 AND date_utilisation IS NULL AND date_revocation IS NULL`, [account.id],
    );
  }
});

test('la limite IP s’applique aussi aux demandes portant sur des identités distinctes', async (t) => {
  const call = await startApp(t, { async sendPasswordRecovery() { assert.fail('Envoi inattendu.'); } });
  for (let attempt = 0; attempt < 21; attempt += 1) {
    const email = `absent-${randomBytes(8).toString('hex')}@edu.uiz.ac.ma`;
    const response = await call('password-recovery/request', { email });
    await response.json();
    assert.equal(response.status, attempt === 20 ? 429 : 202);
  }
});

test('un jeton expiré et un jeton arbitraire renvoient la même erreur', async (t) => {
  const call = await startApp(t, { async sendPasswordRecovery() { assert.fail('Envoi inattendu.'); } });
  const expiredToken = randomBytes(32).toString('base64url');
  await pool.query(
    `INSERT INTO public.reinitialisation_mdp (id_utilisateur, empreinte_jeton, date_creation, date_expiration)
     VALUES ($1, $2, NOW() - INTERVAL '16 minutes', NOW() - INTERVAL '1 minute')`,
    [account.id, fingerprint(expiredToken)],
  );
  const results = [];
  for (const token of [expiredToken, randomBytes(32).toString('base64url')]) {
    const response = await call('password-recovery/reset', { token, newPassword: 'Nouveau mot de passe' });
    assert.equal(response.status, 400);
    results.push(await response.json());
  }
  assert.deepEqual(results[0], results[1]);
  assert.equal(results[0].error.code, 'INVALID_RESET_TOKEN');
});

test('SMTP indisponible en configuration et refus d’envoi n’accordent aucune réinitialisation', async (t) => {
  const disabled = await startApp(t);
  const response = await disabled('password-recovery/request', { email: account.email });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'RECOVERY_UNAVAILABLE');

  let rejectedToken;
  const call = await startApp(t, {
    async sendPasswordRecovery({ url }) {
      rejectedToken = new URL(url).hash.split('token=')[1];
      throw new Error('Refus SMTP de la fixture');
    },
  });
  assert.equal((await call('password-recovery/request', { email: account.email })).status, 202);
  await until(async () => rejectedToken && await repository.findActiveUser(fingerprint(rejectedToken)) === null);
  const rejected = await call('password-recovery/reset', {
    token: rejectedToken, newPassword: 'Nouveau mot de passe',
  });
  assert.equal(rejected.status, 400);
});
