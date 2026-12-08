import { spawnSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { readFile, writeFile, mkdtemp, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rootCertificates } from 'node:tls';
import { parseEnv } from 'node:util';

import { escapeIdentifier } from 'pg';

import { isNeonHost, loadPostgresConfig } from '../src/config/env.js';
import { createPool } from '../src/db/pool.js';

const profile = process.argv[3] ?? new URL('../.env.neon', import.meta.url);
const applicationRole = 'university_life_app';

async function checkPsql(psql, env) {
  const root = rootCertificates.find((pem) => new X509Certificate(pem).subject.includes('CN=ISRG Root X1'));
  if (!root) throw new Error('Racine publique ISRG Root X1 indisponible.');
  const directory = await mkdtemp(join(tmpdir(), 'ul-neon-ca-'));
  const rootFile = join(directory, 'isrg-root-x1.pem');
  try {
    await writeFile(rootFile, root);
    const system = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG/i.test(key)));
    const result = spawnSync(psql, ['-X', '-w', '-qAt', '-v', 'ON_ERROR_STOP=1',
      '-c', '\\conninfo', '-c', "SELECT 1, current_setting('transaction_read_only')"], {
      env: {
        ...system, PGHOST: env.PGHOST, PGPORT: env.PGPORT ?? '5432', PGDATABASE: env.PGDATABASE,
        PGUSER: env.PGUSER, PGPASSWORD: env.PGPASSWORD, PGSSLMODE: 'verify-full',
        PGSSLROOTCERT: rootFile, PGCHANNELBINDING: 'require', PGCONNECT_TIMEOUT: '10',
        PGOPTIONS: '-c default_transaction_read_only=on',
      },
      encoding: 'utf8', timeout: 15000, windowsHide: true,
    });
    if (result.status !== 0 || !/^1\|on$/m.test(result.stdout ?? '')) {
      return { ok: false, code: result.error?.code ?? 'PSQL_CHECK_FAILED' };
    }
    return { ok: true, tls: 'verify-full', channelBinding: 'require', readOnly: true };
  } finally {
    await unlink(rootFile).catch(() => {});
    await rmdir(directory);
  }
}

async function inspect(client) {
  const { rows: [connection] } = await client.query(`
    SELECT 1 AS ok, current_database() AS database, current_user AS role,
      current_setting('server_version') AS version, current_setting('transaction_read_only') AS read_only
  `);
  if (connection.read_only !== 'on') throw new Error('Mode lecture seule indisponible.');

  const { rows: tables } = await client.query(`
    SELECT c.relname AS name
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY c.relname
  `);
  const { rows: columns } = await client.query(`
    SELECT table_name, column_name, data_type, character_maximum_length, is_nullable, is_identity,
      CASE WHEN column_name = ANY(ARRAY['changement_mdp_requis','actif','date_creation',
        'date_expiration','date_mise_a_jour','date_derniere_activite','date_lecture']) THEN column_default END AS default
    FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position
  `);
  const { rows: constraints } = await client.query(`
    SELECT cl.relname AS table_name, con.conname AS name, con.contype AS type,
      pg_get_constraintdef(con.oid) AS definition
    FROM pg_constraint con JOIN pg_class cl ON cl.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    WHERE n.nspname = 'public' AND con.contype IN ('p', 'f', 'u', 'c')
    ORDER BY cl.relname, con.conname
  `);
  const { rows: indexes } = await client.query(`
    SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname
  `);
  const { rows: roles } = await client.query(`
    SELECT rolname, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls, rolcanlogin,
      has_database_privilege(rolname, current_database(), 'CONNECT') AS can_connect,
      has_schema_privilege(rolname, 'public', 'USAGE') AS schema_usage,
      has_schema_privilege(rolname, 'public', 'CREATE') AS schema_create
    FROM pg_roles WHERE rolname = current_user OR rolname = $1 ORDER BY rolname
  `, [applicationRole]);
  const { rows: grants } = await client.query(`
    SELECT table_name, grantee, privilege_type FROM information_schema.table_privileges
    WHERE table_schema = 'public' AND grantee IN (current_user::text, $1, 'PUBLIC')
    UNION ALL
    SELECT table_name || '.' || column_name, grantee, privilege_type FROM information_schema.column_privileges
    WHERE table_schema = 'public' AND grantee IN ($1, 'PUBLIC')
      AND NOT EXISTS (SELECT 1 FROM information_schema.table_privileges t
        WHERE t.table_schema = 'public' AND t.table_name = column_privileges.table_name
          AND t.grantee = column_privileges.grantee AND t.privilege_type = column_privileges.privilege_type)
    ORDER BY 1, 2, 3
  `, [applicationRole]);
  const { rows: sequenceGrants } = await client.query(`
    SELECT c.relname AS sequence, p.privilege
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN pg_roles r CROSS JOIN unnest(ARRAY['USAGE', 'SELECT', 'UPDATE']) AS p(privilege)
    WHERE c.relkind = 'S' AND n.nspname = 'public' AND r.rolname = $1
      AND has_sequence_privilege(r.oid, c.oid, p.privilege) ORDER BY c.relname, p.privilege
  `, [applicationRole]);
  const names = new Set(tables.map(({ name }) => name));
  const counts = Object.create(null);
  for (const { name } of tables) {
    const { rows: [row] } = await client.query(`SELECT count(*) AS count FROM public.${escapeIdentifier(name)}`);
    counts[name] = row.count;
  }
  const references = {};
  if (names.has('filiere')) {
    references.filieres = (await client.query('SELECT nom FROM public.filiere WHERE nom = ANY($1) ORDER BY nom',
      [['ADIA', 'IL', 'SISE']])).rows.map(({ nom }) => nom);
  }
  if (names.has('semestre')) {
    references.s5 = (await client.query("SELECT count(*) AS count FROM public.semestre WHERE nom IN ('S5', '5', 'Semestre 5')")).rows[0].count;
  }
  if (names.has('utilisateur')) {
    references.comptesParRole = (await client.query('SELECT role, count(*) AS count FROM public.utilisateur GROUP BY role ORDER BY role')).rows;
  }
  return { connection, tables, columns, constraints, indexes, roles, grants, sequenceGrants, counts, references };
}

async function audit() {
  const env = parseEnv(await readFile(profile, 'utf8'));
  if (!env.PGPASSWORD || env.PGPASSWORD.startsWith('<')) {
    console.error('Le mot de passe du profil .env.neon est à renseigner localement.');
    process.exitCode = 2;
    return;
  }
  if (!env.PGHOST || !isNeonHost(env.PGHOST) || env.PGSSLMODE !== 'verify-full') {
    console.error('Le profil d’audit doit viser Neon avec PGSSLMODE=verify-full.');
    process.exitCode = 2;
    return;
  }

  // libpq impose le channel binding. pg le négocie lorsqu’il est proposé.
  const psql = await checkPsql(process.argv[2] ?? 'psql', env);
  const config = loadPostgresConfig({ ...env, PGCHANNELBINDING: 'prefer' });
  const started = performance.now();
  const pool = createPool({ ...config, options: '-c default_transaction_read_only=on' });
  try {
    const client = await pool.connect();
    const connectMs = Math.round(performance.now() - started);
    try {
      const stream = client.connection.stream;
      if (!stream.encrypted || !stream.authorized) throw new Error('TLS vérifié requis.');
      await client.query('BEGIN READ ONLY');
      const details = await inspect(client);
      await client.query('ROLLBACK');
      console.log(JSON.stringify({
        psql, node: { tls: stream.getProtocol(), authorized: stream.authorized,
          channelBinding: 'prefer', connectMs, durationMs: Math.round(performance.now() - started) }, ...details,
      }, null, 2));
      if (!psql.ok) process.exitCode = 1;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

try {
  await audit();
} catch (error) {
  const code = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'AUDIT_FAILED';
  console.error(`Audit Neon interrompu (${code}). Vérifiez la connexion et le profil local.`);
  process.exitCode = 1;
}
