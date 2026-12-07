// Données de test : un compte par rôle + un petit référentiel académique.
// Utilisation (après les migrations 001 à 007) :
//   PowerShell : $env:SEED_PASSWORD="<mot de passe, 12 caractères minimum>"; npm run db:seed
// Le mot de passe n'est jamais écrit dans le dépôt. À ne jamais lancer sur une base de production.
// Les mots de passe sont hachés avec le même service Argon2id que l'authentification.
import { loadPostgresConfig } from '../src/config/env.js';
import { createPool } from '../src/db/pool.js';
import { createArgon2PasswordService } from '../src/modules/auth/auth.password.js';

const PASSWORD = process.env.SEED_PASSWORD ?? '';
const DOMAIN = 'edu.uiz.ac.ma';

if (PASSWORD.length < 12) {
  console.error('Définissez SEED_PASSWORD (12 caractères minimum) dans votre terminal.');
  process.exit(1);
}

const config = loadPostgresConfig();
if (!config) {
  console.error('Renseignez PGDATABASE, PGUSER et PGPASSWORD dans backend/.env.');
  process.exit(1);
}

const pool = createPool(config);
const passwords = await createArgon2PasswordService();
const hash = await passwords.hash(PASSWORD);

async function insertUser(client, nom, prenom, login, role) {
  const result = await client.query(
    `INSERT INTO utilisateur (nom, prenom, email, mot_de_passe, role)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id_utilisateur`,
    [nom, prenom, `${login}@${DOMAIN}`, hash, role],
  );
  return result.rows[0].id_utilisateur;
}

async function insertOne(client, sql, params) {
  const result = await client.query(sql, params);
  return Object.values(result.rows[0])[0];
}

const client = await pool.connect();

try {
  const existing = await client.query(
    'SELECT 1 FROM utilisateur WHERE email = $1',
    [`admin@${DOMAIN}`],
  );
  if (existing.rowCount) {
    console.log('Les données de test sont déjà présentes. Rien à faire.');
  } else {
    await client.query('BEGIN');

    // Référentiel académique
    const filiere = await insertOne(client,
      `INSERT INTO filiere (nom, description) VALUES ($1, $2) RETURNING id_filiere`,
      ['Génie Informatique', 'Filière de test']);
    const semestre = await insertOne(client,
      `INSERT INTO semestre (nom, date_debut, date_fin) VALUES ($1, $2, $3) RETURNING id_semestre`,
      ['Semestre 1', '2026-09-15', '2027-01-31']);
    await client.query(
      `INSERT INTO semestre (nom, date_debut, date_fin) VALUES ($1, $2, $3)`,
      ['Semestre 2', '2027-02-15', '2027-06-30']);

    const g1 = await insertOne(client,
      `INSERT INTO groupe (nom, id_filiere) VALUES ($1, $2) RETURNING id_groupe`,
      ['G1', filiere]);
    const g2 = await insertOne(client,
      `INSERT INTO groupe (nom, id_filiere) VALUES ($1, $2) RETURNING id_groupe`,
      ['G2', filiere]);

    const modules = {};
    for (const [code, intitule] of [
      ['BD101', 'Bases de données'],
      ['MOB101', 'Développement mobile'],
      ['RES101', 'Réseaux informatiques'],
      ['ALG101', 'Algorithmique'],
    ]) {
      modules[code] = await insertOne(client,
        `INSERT INTO module (code, intitule, id_filiere, id_semestre)
         VALUES ($1, $2, $3, $4) RETURNING id_module`,
        [code, intitule, filiere, semestre]);
    }

    // Comptes de test : un administrateur, deux professeurs, trois étudiants
    await insertUser(client, 'Admin', 'Test', 'admin', 'admin');

    const prof1 = await insertOne(client,
      `INSERT INTO professeur (id_utilisateur, specialite) VALUES ($1, $2) RETURNING id_professeur`,
      [await insertUser(client, 'Alami', 'Karim', 'prof1', 'professeur'), 'Bases de données']);
    const prof2 = await insertOne(client,
      `INSERT INTO professeur (id_utilisateur, specialite) VALUES ($1, $2) RETURNING id_professeur`,
      [await insertUser(client, 'Bennani', 'Sara', 'prof2', 'professeur'), 'Développement mobile']);

    const etudiants = [];
    for (const [nom, prenom, login, groupe] of [
      ['Idrissi', 'Amine', 'etu1', g1],
      ['Tazi', 'Salma', 'etu2', g1],
      ['Chraibi', 'Youssef', 'etu3', g2],
    ]) {
      etudiants.push(await insertOne(client,
        `INSERT INTO etudiant (id_utilisateur, id_groupe) VALUES ($1, $2) RETURNING id_etudiant`,
        [await insertUser(client, nom, prenom, login, 'etudiant'), groupe]));
    }

    // Affectations, une séance et une demande d'attestation pour tester les autres espaces
    const aff1 = await insertOne(client,
      `INSERT INTO affectation (id_professeur, id_module, id_groupe) VALUES ($1, $2, $3) RETURNING id_affectation`,
      [prof1, modules.BD101, g1]);
    await client.query(
      `INSERT INTO affectation (id_professeur, id_module, id_groupe) VALUES ($1, $2, $3)`,
      [prof1, modules.BD101, g2]);
    await client.query(
      `INSERT INTO affectation (id_professeur, id_module, id_groupe) VALUES ($1, $2, $3)`,
      [prof2, modules.MOB101, g1]);

    await client.query(
      `INSERT INTO seance (id_affectation, date_seance, heure_debut, heure_fin, salle, type)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [aff1, '2026-11-12', '10:30', '12:00', 'B12', 'cours']);
    await client.query(
      `INSERT INTO demande_attestation (id_etudiant, type) VALUES ($1, $2)`,
      [etudiants[0], 'Attestation de scolarité']);

    await client.query('COMMIT');
    console.log('Données de test créées.');
    console.log('Mot de passe de tous les comptes : celui de SEED_PASSWORD.');
    console.log(`admin@${DOMAIN} | prof1@${DOMAIN} | prof2@${DOMAIN}`);
    console.log(`etu1@${DOMAIN} | etu2@${DOMAIN} | etu3@${DOMAIN}`);
  }
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error(`Échec du chargement des données de test (${error.code ?? error.message}).`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}