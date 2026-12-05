-- =====================================================================
-- Migration 005 : droits du rôle PostgreSQL applicatif (SQL pur, compatible pgAdmin)
-- Le rôle doit exister AVANT : pgAdmin > Login/Group Roles > Create > Login/Group Role
--   Name : university_life_app | Definition : mot de passe fort
--   Privileges : Can login = Yes, tout le reste = No (pas de superutilisateur).
-- Aucun mot de passe n'est écrit dans ce fichier.
-- Le rôle peut lire et écrire les données, mais pas créer ni supprimer de tables.
-- =====================================================================
BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'university_life_app') THEN
        RAISE EXCEPTION 'Le role university_life_app n''existe pas : creez-le d''abord (LOGIN, sans superutilisateur).';
    END IF;
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO university_life_app', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO university_life_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO university_life_app;
-- Les tables SERIAL utilisent des séquences : droit nécessaire pour les INSERT.
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO university_life_app;

-- Pour les tables créées plus tard par les prochaines migrations
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO university_life_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO university_life_app;

COMMIT;
