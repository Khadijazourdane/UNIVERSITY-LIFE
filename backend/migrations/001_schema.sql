-- University Life : schéma PostgreSQL (version proposée, à valider avec l'équipe).
-- Les noms de tables et de colonnes suivent ceux utilisés par le backend
-- (auth, teacher) et par les écrans Flutter.
-- Exécution : psql -U <role> -d <base> -f migrations/001_schema.sql

CREATE TABLE utilisateur (
  id_utilisateur SERIAL PRIMARY KEY,
  nom            VARCHAR(60)  NOT NULL,
  prenom         VARCHAR(60)  NOT NULL,
  email          VARCHAR(100) NOT NULL UNIQUE,
  mot_de_passe   VARCHAR(255) NOT NULL,
  role           VARCHAR(10)  NOT NULL
                 CHECK (role IN ('etudiant', 'professeur', 'admin')),
  -- Le backend enregistre les adresses en minuscules.
  CHECK (email = lower(email))
);

CREATE TABLE filiere (
  id_filiere  SERIAL PRIMARY KEY,
  nom         VARCHAR(100) NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE semestre (
  id_semestre SERIAL PRIMARY KEY,
  nom         VARCHAR(50) NOT NULL UNIQUE,
  date_debut  DATE NOT NULL,
  date_fin    DATE NOT NULL,
  CHECK (date_fin > date_debut)
);

CREATE TABLE groupe (
  id_groupe  SERIAL PRIMARY KEY,
  nom        VARCHAR(50) NOT NULL,
  id_filiere INT NOT NULL REFERENCES filiere (id_filiere),
  UNIQUE (nom, id_filiere)
);

CREATE TABLE module (
  id_module   SERIAL PRIMARY KEY,
  code        VARCHAR(20)  NOT NULL UNIQUE,
  intitule    VARCHAR(150) NOT NULL,
  id_filiere  INT NOT NULL REFERENCES filiere (id_filiere),
  id_semestre INT NOT NULL REFERENCES semestre (id_semestre)
);

CREATE TABLE etudiant (
  id_etudiant    SERIAL PRIMARY KEY,
  id_utilisateur INT NOT NULL UNIQUE
                 REFERENCES utilisateur (id_utilisateur) ON DELETE CASCADE,
  -- NULL = étudiant sans groupe
  id_groupe      INT REFERENCES groupe (id_groupe)
);

CREATE TABLE professeur (
  id_professeur  SERIAL PRIMARY KEY,
  id_utilisateur INT NOT NULL UNIQUE
                 REFERENCES utilisateur (id_utilisateur) ON DELETE CASCADE,
  specialite     VARCHAR(100)
);

-- Un professeur enseigne un module à un groupe.
CREATE TABLE affectation (
  id_affectation SERIAL PRIMARY KEY,
  id_professeur  INT NOT NULL REFERENCES professeur (id_professeur),
  id_module      INT NOT NULL REFERENCES module (id_module),
  id_groupe      INT NOT NULL REFERENCES groupe (id_groupe),
  UNIQUE (id_professeur, id_module, id_groupe)
);

CREATE TABLE seance (
  id_seance      SERIAL PRIMARY KEY,
  id_affectation INT NOT NULL REFERENCES affectation (id_affectation),
  date_seance    DATE NOT NULL,
  heure_debut    TIME NOT NULL,
  heure_fin      TIME NOT NULL,
  salle          VARCHAR(30),
  type           VARCHAR(10) NOT NULL DEFAULT 'cours'
                 CHECK (type IN ('cours', 'td', 'tp')),
  CHECK (heure_fin > heure_debut)
);

CREATE TABLE absence (
  id_absence  SERIAL PRIMARY KEY,
  id_etudiant INT NOT NULL REFERENCES etudiant (id_etudiant) ON DELETE CASCADE,
  id_seance   INT NOT NULL REFERENCES seance (id_seance) ON DELETE CASCADE,
  justifiee   BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (id_etudiant, id_seance)
);

CREATE TABLE note (
  id_note         SERIAL PRIMARY KEY,
  id_etudiant     INT NOT NULL REFERENCES etudiant (id_etudiant) ON DELETE CASCADE,
  id_module       INT NOT NULL REFERENCES module (id_module),
  type_evaluation VARCHAR(10) NOT NULL
                  CHECK (type_evaluation IN ('ds', 'tp', 'examen')),
  valeur          NUMERIC(4, 2) NOT NULL CHECK (valeur >= 0 AND valeur <= 20),
  publiee         BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (id_etudiant, id_module, type_evaluation)
);

CREATE TABLE cours (
  id_cours         SERIAL PRIMARY KEY,
  id_affectation   INT NOT NULL REFERENCES affectation (id_affectation),
  titre            VARCHAR(150) NOT NULL,
  fichier_pdf      VARCHAR(255) NOT NULL,
  date_publication TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE emploi_du_temps (
  id_emploi      SERIAL PRIMARY KEY,
  id_groupe      INT NOT NULL REFERENCES groupe (id_groupe),
  id_affectation INT NOT NULL REFERENCES affectation (id_affectation),
  jour           VARCHAR(10) NOT NULL
                 CHECK (jour IN ('lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi')),
  heure_debut    TIME NOT NULL,
  heure_fin      TIME NOT NULL,
  salle          VARCHAR(30) NOT NULL,
  CHECK (heure_fin > heure_debut)
);

CREATE TABLE demande_attestation (
  id_demande   SERIAL PRIMARY KEY,
  id_etudiant  INT NOT NULL REFERENCES etudiant (id_etudiant) ON DELETE CASCADE,
  type         VARCHAR(40) NOT NULL
               CHECK (type IN ('Attestation de scolarité', 'Relevé de notes', 'Attestation de réussite')),
  date_demande TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  statut       VARCHAR(10) NOT NULL DEFAULT 'pending'
               CHECK (statut IN ('pending', 'accepted', 'refused')),
  motif_refus  TEXT
);

-- id_groupe NULL = annonce pour tous les étudiants
CREATE TABLE notification (
  id_notification SERIAL PRIMARY KEY,
  titre           VARCHAR(100) NOT NULL,
  message         TEXT NOT NULL,
  date_envoi      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  id_groupe       INT REFERENCES groupe (id_groupe) ON DELETE CASCADE
);

-- Index sur les clés étrangères les plus utilisées dans les jointures.
CREATE INDEX idx_groupe_filiere     ON groupe (id_filiere);
CREATE INDEX idx_module_filiere     ON module (id_filiere);
CREATE INDEX idx_module_semestre    ON module (id_semestre);
CREATE INDEX idx_etudiant_groupe    ON etudiant (id_groupe);
CREATE INDEX idx_affectation_groupe ON affectation (id_groupe);
CREATE INDEX idx_seance_affectation ON seance (id_affectation);

-- Droits du rôle applicatif (à décommenter après validation avec l'équipe).
-- Le rôle doit déjà exister (LOGIN, sans superutilisateur).
-- GRANT USAGE ON SCHEMA public TO university_life_app;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO university_life_app;
-- GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO university_life_app;
