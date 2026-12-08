-- =====================================================================
-- Migration 002 : changement obligatoire du mot de passe (EF-05)
-- Branche : fix/db-s5
-- Ajoute utilisateur.changement_mdp_requis (BOOLEAN NOT NULL DEFAULT FALSE)
-- Les données existantes sont préservées : tous les comptes passent à FALSE.
-- =====================================================================
BEGIN;
ALTER TABLE utilisateur
    ADD COLUMN IF NOT EXISTS changement_mdp_requis BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN utilisateur.changement_mdp_requis IS
    'TRUE = mot de passe temporaire, changement obligatoire a la prochaine connexion (EF-05)';

-- Comptes existants réellement temporaires : à passer à TRUE après vérification
-- avec l'équipe (aucun critère fiable n'existe dans le schéma actuel).
-- Exemple (à adapter, NE PAS décommenter sans vérifier) :
-- UPDATE utilisateur SET changement_mdp_requis = TRUE
--  WHERE email IN ('compte.temporaire1@...', 'compte.temporaire2@...');

COMMIT;

-- ROLLBACK (manuel) :
-- ALTER TABLE utilisateur DROP COLUMN IF EXISTS changement_mdp_requis;
