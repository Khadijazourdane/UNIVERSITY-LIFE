# Coordination PostgreSQL avec Ghizlane

## Mise à jour du 7 décembre 2026

**Neon partagé contrôlé le soir du 7 décembre.** `002` à `006` sont représentées dans le catalogue réel. Les trois contrats Auth/Push et les deux structures de notification sont présents. La migration candidate antérieure reste une pièce de revue. Le DDL officiel et ses contraintes sont la référence de mise en service. Le besoin restant concerne les données S5, le secret du rôle applicatif et les limites de son DML. [Relevé et décisions Neon](postgresql-neon.md)

```mermaid
erDiagram
    UTILISATEUR ||--o{ REINITIALISATION_MDP : "empreintes de récupération"
    UTILISATEUR ||--o{ APPAREIL : "installations FCM"
    UTILISATEUR o|--o{ NOTIFICATION : "cible individuelle"
    GROUPE o|--o{ NOTIFICATION : "cible collective"
    NOTIFICATION ||--o{ NOTIFICATION_LECTURE : "suivi de lecture"
    UTILISATEUR ||--o{ NOTIFICATION_LECTURE : "lecteur"
```

Le contrôle du catalogue confirme les FK du diagramme et la contrainte autorisant au plus une cible par notification. Les identifiants uniques d’installation et de jeton sont en place. Le peuplement S5 doit être décidé avec Ghizlane à partir des référentiels existants. Préserver les filières, semestres et comptes partagés et vérifier les doublons avant tout ajout autorisé.

La PR 13, dans `origin/main` à `9a947ec`, officialise EF-05 dans `002`, EF-06 dans `003`, EF-38 dans `004`, les droits SQL dans `005` et le ciblage et la lecture des notifications internes dans `006`. Ces fichiers ont été rejoués sur un cluster PostgreSQL 17 isolé. Le compte fictif créé avant `002` a conservé son identifiant et son hash. Son nouveau drapeau vaut `FALSE`. Le seed S5 local exécuté sous rôle applicatif a produit trois filières, neuf modules, six affectations et trois séances. Les trois rôles ont passé l’accès limité, le changement obligatoire et la révocation en HTTPS.

| Contrat | DDL officiel et point de contrôle |
| --- | --- |
| EF-05 · `002` | Contrat inchangé. `BOOLEAN NOT NULL DEFAULT FALSE`. Les nouveaux comptes temporaires reçoivent `TRUE` dans la transaction de création. |
| EF-06 · `003` | Ajoute `ON DELETE CASCADE`, le format SHA-256 hex et l’ordre création/expiration. Les index officiels portent sur l’utilisateur et l’expiration. Ils diffèrent de l’index partiel candidat. |
| EF-38 · `004` | Ajoute `ON DELETE CASCADE`. Le contrat d’identifiant, de jeton, de plateforme et d’activité est compatible. L’index officiel porte sur la paire utilisateur/actif. |
| Droits · `005` | Exige `university_life_app` avant application et accorde le DML sur toutes les tables de `public`, ainsi que des droits sur séquences et objets futurs. Confirmer les droits effectifs sur Neon et décider du resserrement à partir du [détail Auth/Push](#droits-auth-et-push). |
| Notifications · `006` | Admet un destinataire individuel ou un groupe et crée `notification_lecture`. Le schéma permet le raccordement, qui relève encore des routeurs métier. |

Demander à Ghizlane les migrations effectivement appliquées sur Neon, le nom du rôle applicatif, les droits approuvés et les comptes fictifs autorisés pour une recette limitée. Comparer ces réponses à l’audit en lecture seule avant tout changement. Les FK officielles suppriment les réinitialisations et appareils si leur utilisateur est supprimé. La politique de suppression des comptes doit en tenir compte.

## Contrats candidats du 3 décembre

Référence vérifiée le 3 décembre 2026 · `origin/main` à `ed9f29e1246f321cc5ec78fdf7a4d051c5cd29d9`. Le seul DDL versionné est `backend/migrations/001_schema.sql`. Le [SQL candidat](examples/ef05-ef06-ef38-candidate.sql) a été testé sur une copie isolée et attend la migration officielle de Ghizlane.

## Migrations candidates et contraintes

Numéroter les ajouts après la dernière migration de `main` au moment de la publication. Conserver les identifiants ci-dessous, utilisés dans les requêtes Express.

| Ordre | Contrat SQL | Contrôle à la migration |
| --- | --- | --- |
| EF-05 | `public.utilisateur.changement_mdp_requis BOOLEAN NOT NULL DEFAULT FALSE` | Les comptes existants conservent `FALSE`, sauf décision et mise à jour ciblée. Le backend lit ce champ à la connexion et à la restauration de session. |
| EF-06 | `public.reinitialisation_mdp` avec `id_reinitialisation BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`, `id_utilisateur INTEGER NOT NULL` FK vers `public.utilisateur(id_utilisateur)`, `empreinte_jeton CHAR(64) NOT NULL UNIQUE` (SHA-256 hex), `date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `date_expiration TIMESTAMPTZ NOT NULL`, `date_utilisation TIMESTAMPTZ` et `date_revocation TIMESTAMPTZ` nullables. | Index partiel sur `id_utilisateur` où `date_utilisation IS NULL AND date_revocation IS NULL`. Expiration à 15 minutes fixée par le dépôt SQL, émission atomique avec révocation de la précédente, consommation unique et changement du mot de passe dans la même transaction. |
| EF-38 | `public.appareil` avec `id_appareil BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`, `id_utilisateur INTEGER NOT NULL` FK vers `public.utilisateur(id_utilisateur)`, `identifiant_installation UUID NOT NULL UNIQUE`, `jeton_fcm TEXT NOT NULL UNIQUE`, `plateforme VARCHAR(20) NOT NULL CHECK (plateforme IN ('android','web'))`, `actif BOOLEAN NOT NULL DEFAULT TRUE`. `date_creation`, `date_mise_a_jour` et `date_derniere_activite` en `TIMESTAMPTZ NOT NULL DEFAULT NOW()`. | Index partiel sur `id_utilisateur` où `actif`. Plusieurs installations par compte. Unicité globale de l’installation et du jeton, y compris lorsqu’une ligne est désactivée. Réassociation sous verrou transactionnel avec révision et nouvelle authentification. |

La candidate utilise l’action FK `NO ACTION` par défaut. Décider avec l’équipe comment purger les réinitialisations expirées et les installations désactivées avant suppression d’un compte. Une règle de conservation et une éventuelle cascade doivent être décidées explicitement. Toute purge d’installation modifie la possibilité de réassociation. Le backend sérialise déjà les émissions par compte avec `FOR UPDATE`. Les éventuels `CHECK` imposant le format hexadécimal et `date_expiration > date_creation` peuvent être ajoutés par Ghizlane après vérification des données et des fixtures. Ils ne figurent pas dans le DDL testé.

## Droits Auth et push

Le propriétaire des objets applique le DDL. Le rôle applicatif `ul_integration_app` est un exemple de nom à remplacer au besoin. L’essai local a utilisé un rôle SQL distinct avec ces droits Auth/push. Pour une base déjà peuplée, la migration EF-05 précède les droits sur la colonne et les deux tables doivent exister avant les droits correspondants.

```sql
GRANT CONNECT ON DATABASE university_life TO ul_integration_app;
GRANT USAGE ON SCHEMA public TO ul_integration_app;

GRANT SELECT ON public.utilisateur TO ul_integration_app;
GRANT UPDATE (mot_de_passe, changement_mdp_requis)
  ON public.utilisateur TO ul_integration_app;

GRANT SELECT, INSERT ON public.reinitialisation_mdp TO ul_integration_app;
GRANT UPDATE (date_utilisation, date_revocation)
  ON public.reinitialisation_mdp TO ul_integration_app;

GRANT SELECT, INSERT ON public.appareil TO ul_integration_app;
GRANT UPDATE (id_utilisateur, jeton_fcm, plateforme, actif,
              date_mise_a_jour, date_derniere_activite)
  ON public.appareil TO ul_integration_app;
```

Les insertions dans les nouvelles tables utilisent les colonnes `IDENTITY`. Les séquences `SERIAL` des modules métier sont à accorder individuellement aux opérations qui en ont besoin. Affecter au rôle de provisionnement le droit d’insérer dans `utilisateur` et dans les tables de profil nécessaires, ainsi que `USAGE` sur les séquences `SERIAL` correspondantes. Les rôles de provisionnement et de maintenance assurent la création et la purge, indépendamment des requêtes Auth/push. Les droits relatifs aux domaines admin et professeur sont listés dans le [guide Neon](postgresql-neon.md#droits-métier-pour-express).

## Création des comptes temporaires

1. Restreindre la création à un administrateur autorisé. Le routeur admin actuel liste les professeurs et étudiants et affecte un groupe étudiant. La création de compte reste à livrer côté admin.
2. Valider le rôle parmi `etudiant`, `professeur` et `admin`. Normaliser l’adresse par suppression des espaces périphériques et passage en minuscules. Respecter le domaine `@edu.uiz.ac.ma` et les tailles de `utilisateur`. Traiter les doublons via la contrainte UNIQUE sur l’adresse.
3. Générer un mot de passe aléatoire distinct par compte. Le hacher avec `createArgon2PasswordService()` de `backend/src/modules/auth/auth.password.js`, qui produit le format Argon2id attendu par le login. Insérer le hash avec `changement_mdp_requis = TRUE` dans la même transaction que le profil `etudiant` ou `professeur` et ses références approuvées. Le rôle `admin` utilise la ligne `utilisateur`. L’identité privilégiée initiale d’un environnement de test relève de son propriétaire.
4. Remettre le mot de passe temporaire par un canal privé. Exclure sa valeur des journaux, CSV, scripts, conversations d’équipe et historiques Git. Les tests partagés utilisent exclusivement des comptes fictifs distincts. Le seed historique contient un mot de passe de démonstration fixe et reste réservé à un usage local isolé.
5. À la première connexion, vérifier que les routes protégées refusent l’accès avec `403 PASSWORD_CHANGE_REQUIRED` jusqu’au changement. Le backend remet le drapeau à `FALSE` après un changement réussi ou une récupération EF-06 valide. Le changement authentifié exige un nouveau mot de passe différent, de 8 à 256 caractères. Tester aussi la révocation des sessions concernées après le remplacement du mot de passe et l’impossibilité de réutiliser un jeton de récupération.

## Validation avant activation

Appliquer le DDL approuvé et les droits sur une copie de recette. Vérifier le login et `/api/auth/me` pour chaque rôle, un premier changement obligatoire, un reset valide et un reset déjà consommé, ainsi que l’inscription et la réassociation de deux installations. Examiner les accès aux tables avec le rôle d’Express. Pour toute base existante, prendre une sauvegarde avant le DDL et vérifier le plan de restauration. En cas de rollback applicatif, remettre l’ancienne version avant toute opération destructive sur les colonnes ou tables. Appliquer les migrations et leurs droits sur l’environnement cible avant de déployer la branche Auth/Push. La disponibilité HTTP de `/health` doit être complétée par un vrai login.

La validation attendue de Ghizlane porte sur la numérotation, le choix transaction unique ou migrations séparées, les droits du rôle applicatif et de provisionnement, les règles de maintenance des lignes expirées ou désactivées et les parcours de création des comptes fictifs.
