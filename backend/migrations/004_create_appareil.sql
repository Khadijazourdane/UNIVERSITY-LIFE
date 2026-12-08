-- =====================================================================
-- Migration 004 : appareils et notifications push FCM (EF-38)
-- Branche : fix/db-s5
-- Un utilisateur peut avoir plusieurs appareils ; une installation
-- (identifiant_installation) n'appartient qu'à un seul utilisateur à la fois
-- (UNIQUE) : un changement de compte = UPDATE de id_utilisateur.
-- Les jetons FCM ne doivent jamais être exposés par l'API publique.
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS appareil (
    id_appareil             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_utilisateur          INT         NOT NULL
        REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    identifiant_installation UUID       NOT NULL UNIQUE,
    jeton_fcm               TEXT        NOT NULL UNIQUE,
    plateforme              VARCHAR(20) NOT NULL,
    actif                   BOOLEAN     NOT NULL DEFAULT TRUE,
    date_creation           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    date_mise_a_jour        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    date_derniere_activite  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_appareil_plateforme CHECK (plateforme IN ('android', 'web'))
);

CREATE INDEX IF NOT EXISTS idx_appareil_utilisateur_actif ON appareil (id_utilisateur, actif);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'university_life_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON appareil TO university_life_app;
    END IF;
END $$;

COMMIT;

-- ROLLBACK (manuel) :
-- DROP TABLE IF EXISTS appareil;
