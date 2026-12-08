-- Schéma de test EF-06. Charger après schema.sql dans la fixture Auth.
DO $fixture$
BEGIN
  IF current_database() <> 'university_life_auth_test' THEN
    RAISE EXCEPTION 'Cette fixture est réservée à la base university_life_auth_test.';
  END IF;
END;
$fixture$;

CREATE TABLE public.reinitialisation_mdp (
  id_reinitialisation BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_utilisateur INT NOT NULL REFERENCES public.utilisateur (id_utilisateur),
  empreinte_jeton CHAR(64) NOT NULL UNIQUE,
  date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  date_expiration TIMESTAMPTZ NOT NULL,
  date_utilisation TIMESTAMPTZ,
  date_revocation TIMESTAMPTZ
);

CREATE INDEX ON public.reinitialisation_mdp (id_utilisateur)
  WHERE date_utilisation IS NULL AND date_revocation IS NULL;

GRANT SELECT, INSERT ON public.reinitialisation_mdp TO university_life_auth_test_app;
GRANT UPDATE (date_utilisation, date_revocation) ON public.reinitialisation_mdp TO university_life_auth_test_app;
