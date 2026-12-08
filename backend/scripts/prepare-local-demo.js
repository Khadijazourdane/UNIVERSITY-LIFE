import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { access, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { isLocalPostgres, loadPostgresConfig } from '../src/config/env.js';

const backend = fileURLToPath(new URL('../', import.meta.url));
const profilePath = resolve(process.argv[2] ?? resolve(backend, '.env.demo-local'));
const configuration = loadPostgresConfig();
const demonstrationDay = process.env.DEMO_SESSION_DATE;
if (demonstrationDay) {
  const parsed = new Date(`${demonstrationDay}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(demonstrationDay) || Number.isNaN(parsed.getTime())
      || parsed.toISOString().slice(0, 10) !== demonstrationDay || parsed.getUTCDay() === 0) {
    throw new Error('DEMO_SESSION_DATE doit désigner un jour valide, du lundi au samedi.');
  }
}
if (!isLocalPostgres(configuration) || configuration.database !== 'postgres') {
  throw new Error('Sélectionner explicitement le cluster PostgreSQL local et la base postgres.');
}
if (!/^\.env\.demo-[a-z0-9-]+$/.test(profilePath.split(/[\\/]/).at(-1))) {
  throw new Error('Le profil généré doit porter un nom .env.demo-* ignoré par Git.');
}
try {
  await access(profilePath);
  throw new Error('Le profil existe déjà. Réutilisez cette base ou choisissez un autre profil.');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const suffix = randomBytes(5).toString('hex');
const database = `ul_soutenance_${suffix}`;
const role = `ul_soutenance_app_${suffix}`;
const rolePassword = randomBytes(32).toString('hex');
const demoPassword = randomBytes(18).toString('base64url');
const bootstrap = new pg.Client(configuration);
await bootstrap.connect();
try {
  const { rows: [operator] } = await bootstrap.query(
    'SELECT rolsuper FROM pg_roles WHERE rolname = current_user',
  );
  if (!operator.rolsuper) throw new Error('Un administrateur du cluster local doit préparer la base.');
  const group = await bootstrap.query("SELECT 1 FROM pg_roles WHERE rolname = 'university_life_app'");
  if (!group.rowCount) await bootstrap.query('CREATE ROLE university_life_app NOLOGIN');
  await bootstrap.query("SET log_statement = 'none'");
  await bootstrap.query("SET log_min_error_statement = 'panic'");
  await bootstrap.query(
    `CREATE ROLE ${role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${rolePassword}' IN ROLE university_life_app`,
  );
  await bootstrap.query(`CREATE DATABASE ${database} TEMPLATE template0`);
  await bootstrap.query(`REVOKE CONNECT ON DATABASE ${database} FROM PUBLIC`);
  await bootstrap.query(`GRANT CONNECT ON DATABASE ${database} TO ${role}`);
} finally {
  await bootstrap.end();
}

const migrations = resolve(backend, 'migrations');
const files = (await readdir(migrations)).filter((file) => /^00[1-7]_.*\.sql$/.test(file)).sort();
if (files.length !== 7) throw new Error('Les sept migrations officielles de recette sont requises.');
const owner = new pg.Client({ ...configuration, database });
await owner.connect();
try {
  for (const file of files) await owner.query(await readFile(resolve(migrations, file), 'utf8'));
} finally {
  await owner.end();
}

const profile = {
  PGHOST: configuration.host,
  PGPORT: String(configuration.port),
  PGDATABASE: database,
  PGUSER: role,
  PGPASSWORD: rolePassword,
  PGSSLMODE: 'disable',
  HOST: '127.0.0.1',
  PORT: '3015',
  AUTH_WEB_ORIGINS: 'https://localhost:8449',
  SEED_PASSWORD: demoPassword,
};
const seed = spawnSync(process.execPath, ['scripts/seed-demo-s5.js'], {
  cwd: backend,
  env: { ...process.env, ...profile },
  stdio: 'ignore',
  timeout: 30_000,
});
if (seed.status !== 0) throw new Error('Le seed S5 a échoué dans la nouvelle base locale.');

const schedule = new pg.Client({ ...configuration, database, user: role, password: rolePassword });
await schedule.connect();
try {
  await schedule.query('BEGIN');
  if (demonstrationDay) await schedule.query('UPDATE seance SET date_seance = $1', [demonstrationDay]);
  await schedule.query(`
    INSERT INTO emploi_du_temps (id_groupe, id_affectation, jour, heure_debut, heure_fin, salle)
    SELECT a.id_groupe, a.id_affectation,
           (ARRAY['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'])[EXTRACT(ISODOW FROM s.date_seance)::int],
           s.heure_debut, s.heure_fin, s.salle
    FROM seance s JOIN affectation a USING (id_affectation)
  `);
  await schedule.query('COMMIT');
} catch (error) {
  await schedule.query('ROLLBACK');
  throw error;
} finally {
  await schedule.end();
}

const certificate = process.env.TLS_CERT_FILE;
const privateKey = process.env.TLS_KEY_FILE;
if (certificate && privateKey) {
  profile.TLS_CERT_FILE = certificate;
  profile.TLS_KEY_FILE = privateKey;
}
const lines = Object.entries(profile).map(([name, value]) => `${name}='${value}'`);
await writeFile(profilePath, `${lines.join('\n')}\n`, { flag: 'wx', mode: 0o600 });
console.log('Base de démonstration locale et comptes S5 prêts. Le profil privé a été écrit.');
