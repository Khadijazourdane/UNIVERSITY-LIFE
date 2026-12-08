-- =====================================================================
-- Migration 006 : notifications ciblées et suivi lu / non lu
-- Besoin du projet : l'écran Notifications du professeur affiche des messages
-- individuels avec un état lu / non lu (TeacherNotificationModel.isRead), et le
-- push FCM (migration 004) cible un utilisateur. Or `notification` ne gère que
-- la diffusion par groupe, sans état de lecture.
--
-- Compatible avec l'existant (aucune colonne ni donnée modifiée) :
--   id_groupe renseigné     -> notification pour un groupe (comme avant)
--   id_utilisateur renseigné -> notification pour une seule personne (nouveau)
--   les deux NULL           -> tous les étudiants (comme avant)
-- =====================================================================
BEGIN;

ALTER TABLE notification
    ADD COLUMN IF NOT EXISTS id_utilisateur INT
        REFERENCES utilisateur (id_utilisateur) ON DELETE CASCADE;

ALTER TABLE notification
    ADD CONSTRAINT ck_notification_une_seule_cible
    CHECK (id_groupe IS NULL OR id_utilisateur IS NULL);

-- Une ligne = un utilisateur a lu une notification (marche aussi pour les diffusions)
CREATE TABLE IF NOT EXISTS notification_lecture (
    id_notification INT NOT NULL
        REFERENCES notification (id_notification) ON DELETE CASCADE,
    id_utilisateur  INT NOT NULL
        REFERENCES utilisateur (id_utilisateur) ON DELETE CASCADE,
    date_lecture    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id_notification, id_utilisateur)
);

CREATE INDEX IF NOT EXISTS idx_notification_utilisateur
    ON notification (id_utilisateur);
CREATE INDEX IF NOT EXISTS idx_notification_lecture_utilisateur
    ON notification_lecture (id_utilisateur);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'university_life_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON notification_lecture TO university_life_app;
    END IF;
END $$;

COMMIT;

-- ROLLBACK (manuel) :
-- DROP TABLE IF EXISTS notification_lecture;
-- ALTER TABLE notification DROP CONSTRAINT IF EXISTS ck_notification_une_seule_cible;
-- ALTER TABLE notification DROP COLUMN IF EXISTS id_utilisateur;
