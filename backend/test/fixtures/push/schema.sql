DO $fixture$
BEGIN
  IF current_database() <> 'university_life_auth_test' THEN
    RAISE EXCEPTION 'Cette fixture est réservée à la base university_life_auth_test.';
  END IF;
END;
$fixture$;

CREATE TABLE public.appareil (
  id_appareil BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_utilisateur INT NOT NULL REFERENCES public.utilisateur (id_utilisateur),
  identifiant_installation UUID NOT NULL UNIQUE,
  jeton_fcm TEXT NOT NULL UNIQUE,
  plateforme VARCHAR(20) NOT NULL CHECK (plateforme IN ('android', 'web')),
  actif BOOLEAN NOT NULL DEFAULT TRUE,
  date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  date_mise_a_jour TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  date_derniere_activite TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON public.appareil (id_utilisateur) WHERE actif;

GRANT SELECT, INSERT ON public.appareil TO university_life_auth_test_app;
GRANT UPDATE (id_utilisateur, jeton_fcm, plateforme, actif, date_mise_a_jour, date_derniere_activite)
  ON public.appareil TO university_life_auth_test_app;
