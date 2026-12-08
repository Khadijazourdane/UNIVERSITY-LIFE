-- Proposition à valider par la responsable des migrations. Après 001_schema.sql.
BEGIN;

ALTER TABLE public.utilisateur
  ADD COLUMN changement_mdp_requis BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE public.reinitialisation_mdp (
  id_reinitialisation BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_utilisateur INTEGER NOT NULL REFERENCES public.utilisateur (id_utilisateur),
  empreinte_jeton CHAR(64) NOT NULL UNIQUE,
  date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  date_expiration TIMESTAMPTZ NOT NULL,
  date_utilisation TIMESTAMPTZ,
  date_revocation TIMESTAMPTZ
);

CREATE INDEX idx_reinitialisation_mdp_utilisateur_active
  ON public.reinitialisation_mdp (id_utilisateur)
  WHERE date_utilisation IS NULL AND date_revocation IS NULL;

CREATE TABLE public.appareil (
  id_appareil BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_utilisateur INTEGER NOT NULL REFERENCES public.utilisateur (id_utilisateur),
  identifiant_installation UUID NOT NULL UNIQUE,
  jeton_fcm TEXT NOT NULL UNIQUE,
  plateforme VARCHAR(20) NOT NULL CHECK (plateforme IN ('android', 'web')),
  actif BOOLEAN NOT NULL DEFAULT TRUE,
  date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  date_mise_a_jour TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  date_derniere_activite TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_appareil_utilisateur_actif
  ON public.appareil (id_utilisateur) WHERE actif;

COMMIT;
