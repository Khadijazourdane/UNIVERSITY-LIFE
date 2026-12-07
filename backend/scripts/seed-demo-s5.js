// Données de démonstration : filières ADIA, IL et SISE, semestre 5.
// Utilisation (après migrations 001 à 006) :
//   SEED_PASSWORD="<mot de passe temporaire, 12 caractères minimum>" node --env-file-if-exists=.env scripts/seed-demo-s5.js
// Le mot de passe n'est jamais écrit dans le dépôt. Les comptes créés sont marqués
// changement_mdp_requis = TRUE (mot de passe temporaire, migration 002).
// À ne jamais lancer sur une base de production.
import { isLocalPostgres, loadPostgresConfig } from '../src/config/env.js';
import { createPool } from '../src/db/pool.js';
import { createArgon2PasswordService } from '../src/modules/auth/auth.password.js';

const DOMAIN = 'edu.uiz.ac.ma';
const PASSWORD = process.env.SEED_PASSWORD ?? '';

if (PASSWORD.length < 12) {
  console.error('Définissez SEED_PASSWORD (12 caractères minimum) dans votre terminal.');
  process.exit(1);
}

const config = loadPostgresConfig();
if (!isLocalPostgres(config)) {
  console.error('Le seed S5 exige une configuration PostgreSQL locale.');
  process.exit(1);
}

const FILIERES = [
  {
    nom: 'ADIA',
    description: 'Analyse de Données et Intelligence Artificielle',
    prof: { nom: 'Alaoui', prenom: 'Hamza', login: 'demo.prof.adia', specialite: 'Science des données' },
    etudiant: { nom: 'Benjelloun', prenom: 'Imane', login: 'demo.etu.adia' },
    modules: [
      ['ADIA501', 'Apprentissage automatique'],
      ['ADIA502', 'Analyse des séries temporelles'],
      ['ADIA503', 'Développement mobile'],
    ],
    seance: { date: '2026-12-07', debut: '08:30', fin: '10:30', salle: 'B204', type: 'cours' },
  },
  {
    nom: 'IL',
    description: 'Ingénierie Logicielle',
    prof: { nom: 'Fassi', prenom: 'Nadia', login: 'demo.prof.il', specialite: 'Génie logiciel' },
    etudiant: { nom: 'Ouazzani', prenom: 'Reda', login: 'demo.etu.il' },
    modules: [
      ['IL501', 'Génie logiciel'],
      ['IL502', 'Développement mobile'],
      ['IL503', 'Bases de données avancées'],
    ],
    seance: { date: '2026-12-08', debut: '10:30', fin: '12:30', salle: 'A12', type: 'tp' },
  },
  {
    nom: 'SISE',
    description: 'Systèmes d\'Information et Systèmes Embarqués',
    prof: { nom: 'Berrada', prenom: 'Omar', login: 'demo.prof.sise', specialite: 'Réseaux' },
    etudiant: { nom: 'Lahlou', prenom: 'Sofia', login: 'demo.etu.sise' },
    modules: [
      ['SISE501', 'Systèmes d\'information'],
      ['SISE502', 'Réseaux informatiques'],
      ['SISE503', 'Systèmes embarqués'],
    ],
    seance: { date: '2026-12-09', debut: '14:00', fin: '16:00', salle: 'A15', type: 'td' },
  },
];

const pool = createPool(config);
const passwords = await createArgon2PasswordService();
const hash = await passwords.hash(PASSWORD);
const client = await pool.connect();

async function insertOne(sql, params) {
  const result = await client.query(sql, params);
  return Object.values(result.rows[0])[0];
}

function insertUser(nom, prenom, login, role) {
  return insertOne(
    `INSERT INTO utilisateur (nom, prenom, email, mot_de_passe, role, changement_mdp_requis)
     VALUES ($1, $2, $3, $4, $5, TRUE)
     RETURNING id_utilisateur`,
    [nom, prenom, `${login}@${DOMAIN}`, hash, role],
  );
}

try {
  const colonne = await client.query(
    `SELECT 1 FROM information_schema.columns
      WHERE table_name = 'utilisateur' AND column_name = 'changement_mdp_requis'`,
  );
  if (!colonne.rowCount) {
    throw new Error('Appliquez d\'abord la migration 002 (changement_mdp_requis).');
  }

  const existing = await client.query(
    'SELECT 1 FROM utilisateur WHERE email = $1',
    [`demo.admin@${DOMAIN}`],
  );
  if (existing.rowCount) {
    console.log('Les données de démonstration S5 sont déjà présentes. Rien à faire.');
  } else {
    await client.query('BEGIN');

    // L'insertion renvoie aussi la ligne existante si le semestre est déjà là.
    const semestre = await insertOne(
      `INSERT INTO semestre (nom, date_debut, date_fin) VALUES ($1, $2, $3)
       ON CONFLICT (nom) DO UPDATE SET nom = EXCLUDED.nom
       RETURNING id_semestre`,
      ['Semestre 5', '2026-09-15', '2027-01-31'],
    );

    await insertUser('Admin', 'Demo', 'demo.admin', 'admin');
    const creees = [];

    for (const f of FILIERES) {
      const filiere = await insertOne(
        `INSERT INTO filiere (nom, description) VALUES ($1, $2)
         ON CONFLICT (nom) DO UPDATE SET description = EXCLUDED.description
         RETURNING id_filiere`,
        [f.nom, f.description],
      );
      const groupe = await insertOne(
        `INSERT INTO groupe (nom, id_filiere) VALUES ($1, $2)
         ON CONFLICT (nom, id_filiere) DO UPDATE SET nom = EXCLUDED.nom
         RETURNING id_groupe`,
        ['G1', filiere],
      );

      const modules = [];
      for (const [code, intitule] of f.modules) {
        modules.push(await insertOne(
          `INSERT INTO module (code, intitule, id_filiere, id_semestre)
           VALUES ($1, $2, $3, $4) RETURNING id_module`,
          [code, intitule, filiere, semestre],
        ));
      }

      const professeur = await insertOne(
        `INSERT INTO professeur (id_utilisateur, specialite) VALUES ($1, $2) RETURNING id_professeur`,
        [await insertUser(f.prof.nom, f.prof.prenom, f.prof.login, 'professeur'), f.prof.specialite],
      );
      const etudiant = await insertOne(
        `INSERT INTO etudiant (id_utilisateur, id_groupe) VALUES ($1, $2) RETURNING id_etudiant`,
        [await insertUser(f.etudiant.nom, f.etudiant.prenom, f.etudiant.login, 'etudiant'), groupe],
      );

      // Le professeur enseigne les deux premiers modules au groupe G1.
      const affectation = await insertOne(
        `INSERT INTO affectation (id_professeur, id_module, id_groupe) VALUES ($1, $2, $3) RETURNING id_affectation`,
        [professeur, modules[0], groupe],
      );
      await client.query(
        `INSERT INTO affectation (id_professeur, id_module, id_groupe) VALUES ($1, $2, $3)`,
        [professeur, modules[1], groupe],
      );

      const seance = await insertOne(
        `INSERT INTO seance (id_affectation, date_seance, heure_debut, heure_fin, salle, type)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id_seance`,
        [affectation, f.seance.date, f.seance.debut, f.seance.fin, f.seance.salle, f.seance.type],
      );

      await client.query(
        `INSERT INTO note (id_etudiant, id_module, type_evaluation, valeur, publiee)
         VALUES ($1, $2, 'ds', $3, TRUE)`,
        [etudiant, modules[0], 14.5],
      );
      if (f.nom === 'ADIA') {
        await client.query(
          `INSERT INTO absence (id_etudiant, id_seance, justifiee) VALUES ($1, $2, FALSE)`,
          [etudiant, seance],
        );
      }
      if (f.nom === 'IL') {
        await client.query(
          `INSERT INTO demande_attestation (id_etudiant, type) VALUES ($1, 'Relevé de notes')`,
          [etudiant],
        );
      }
      creees.push(f.nom);
    }

    // Annonce pour tous les étudiants (id_groupe NULL)
    await client.query(
      `INSERT INTO notification (titre, message) VALUES ($1, $2)`,
      ['Bienvenue au semestre 5', 'Pensez à changer votre mot de passe temporaire à la première connexion.'],
    );

    await client.query('COMMIT');
    console.log(`Données de démonstration S5 créées (${creees.join(', ')}).`);
    console.log(`Comptes : demo.admin@${DOMAIN}, demo.prof.<filière>@${DOMAIN}, demo.etu.<filière>@${DOMAIN}`);
    console.log('Mot de passe : celui de SEED_PASSWORD (temporaire, changement obligatoire).');
  }
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error(`Échec du chargement (${error.code ?? error.message}).`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
