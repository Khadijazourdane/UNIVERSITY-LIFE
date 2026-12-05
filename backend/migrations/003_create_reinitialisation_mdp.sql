-- =====================================================================
-- Migration 003 : récupération du mot de passe par lien sécurisé (EF-06)
-- Branche : fix/db-s5
-- Seule l'empreinte SHA-256 (64 caractères hexadécimaux) du jeton est stockée.
-- Règles gérées par le backend (pas par la base) : validité de 15 minutes,
-- usage unique, révocation des anciens jetons, transaction unique
-- (consommation du jeton + changement du mot de passe).
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS reinitialisation_mdp (
    id_reinitialisation BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_utilisateur      INT         NOT NULL
        REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    empreinte_jeton     CHAR(64)    NOT NULL UNIQUE,
    date_creation       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    date_expiration     TIMESTAMPTZ NOT NULL,
    date_utilisation    TIMESTAMPTZ,
    date_revocation     TIMESTAMPTZ,
    CONSTRAINT ck_reinit_expiration_apres_creation
        CHECK (date_expiration > date_creation),
    CONSTRAINT ck_reinit_empreinte_hex
        CHECK (empreinte_jeton ~* '^[0-9a-f]{64}$')
);

CREATE INDEX IF NOT EXISTS idx_reinit_utilisateur ON reinitialisation_mdp (id_utilisateur);
CREATE INDEX IF NOT EXISTS idx_reinit_expiration  ON reinitialisation_mdp (date_expiration);

-- Droits minimaux pour le rôle applicatif (ignoré si le rôle n'existe pas encore)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'university_life_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON reinitialisation_mdp TO university_life_app;
    END IF;
END $$;

COMMIT;

-- ROLLBACK (manuel) :
-- DROP TABLE IF EXISTS reinitialisation_mdp;
