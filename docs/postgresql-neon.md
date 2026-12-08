# PostgreSQL partagé sur Neon Free

## Projet de Ghizlane · profil d’intégration du 7 décembre

Le projet partagé existe. Utiliser le profil local ignoré `auth-completion/backend/.env.neon`. Renseigner `PGPASSWORD` dans ce fichier uniquement. Le profil de vérification contient `PGUSER=neondb_owner`, `PGSSLMODE=verify-full` et `PGCHANNELBINDING=require` pour `psql`. Depuis `backend/`, après `npm ci`, utiliser le script d’audit avec le chemin du client PostgreSQL.

```powershell
node scripts/audit-neon.js 'C:\Program Files\PostgreSQL\17\bin\psql.exe'
```

Le script charge exclusivement le profil dédié. Il ouvre la connexion psql avec validation TLS et channel binding obligatoire, puis utilise le pool Express et le pilote `pg` en lecture seule avec TLS vérifié et channel binding préférentiel. `pg` 8.23.1 utilise `enableChannelBinding: true` si le serveur offre SCRAM-SHA-256-PLUS. Il ne sait pas imposer `require` par cette API. Le script limite la sortie au catalogue, aux droits, aux comptages et aux références publiques prévues. Il s’arrête si le profil contient un mot de passe vide.

Pour démarrer Express sur Neon, utiliser un profil séparé avec le rôle applicatif validé par Ghizlane, `PGSSLMODE=verify-full` et `PGCHANNELBINDING=prefer`. Express refuse le profil propriétaire Neon et les modes TLS non conformes. Si le déploiement impose le channel binding obligatoire au backend même avec TLS vérifié, l’équipe doit valider un pilote qui fournit cette garantie. Garder la configuration de développement local et les profils de tests indépendants. Les scripts de seed refusent les hôtes distants et les suites de fixtures vérifient aussi la base et le rôle de test.

**Recette distante du 7 décembre au soir.** `psql 17.12` a exécuté `SELECT 1` sur `neondb` (PostgreSQL 18.7) avec `verify-full`, channel binding obligatoire et transactions en lecture seule. Le pool Node du backend a exécuté `SELECT 1` et lu le catalogue en TLS 1.3 authentifié, avec un délai de connexion observé de 947 ms. Le compte propriétaire a servi uniquement à ce contrôle. L’authentification du rôle applicatif et la reprise après mise en veille restent à tester. [Neon TLS](https://neon.com/docs/connect/connect-securely) · [node-postgres SSL](https://node-postgres.com/features/ssl)

### Grille de comparaison du schéma partagé

Le contrôle local de référence a lu 18 tables, 92 colonnes, 70 contraintes et 42 index. La base Neon dispose des 18 tables et des structures officielles EF‑05, EF‑06, EF‑38 et notifications internes. Les droits observés incluent les écritures Auth et Push.

| Structure attendue | Structure réelle Neon | Conforme | Écart à vérifier | Responsable | Action nécessaire |
| --- | --- | --- | --- | --- | --- |
| EF-05 · `utilisateur.changement_mdp_requis` | Booléen requis, défaut `FALSE` | Oui · `002` | Aucun compte temporaire dans le jeu de données | Ghizlane | Autoriser un compte fictif distinct pour la recette EF‑05. |
| EF-06 · `reinitialisation_mdp` | FK avec cascade, empreinte SHA‑256 unique, dates et index conformes | Oui · `003` | Relais SMTP et boîte de recette indisponibles | Ghizlane et Khadija | Valider un relais privé avant un envoi réel. |
| EF-38 · `appareil` | UUID et jeton uniques, Android/Web, état actif, FK et dates | Oui · `004` | Registre vide avant utilisation | Khadija | Recetter FCM avec le rôle applicatif et un compte autorisé. |
| `university_life_app` | Connectable, accès au schéma et DML sur les tables de `public`, séquences accessibles | Oui par rapport à `005` | DML plus large que le minimum Auth/Push | Ghizlane | Fournir le secret du rôle via un canal privé et arbitrer les droits par module. |
| `notification` et `notification_lecture` | Cible individuelle, contrainte de cible, lecture horodatée et clés | Oui · `006` | Raccordement métier à valider | Ghizlane, Manar, Laila | Recetter persistance, isolation, lecture et déclenchement push. |
| S5 et ADIA/IL/SISE | Génie Informatique, Semestre 1 et Semestre 2 | Jeu de données incomplet | S5 et les trois filières attendues sont absents | Équipe | Coordonner le peuplement S5 autorisé. Utiliser la recette locale S5 en attendant. |

Le rôle `university_life_app` est non-superutilisateur, sans création de schéma, sans `BYPASSRLS` et extérieur à `neon_superuser`. Il dispose de `SELECT`, `INSERT`, `UPDATE` et `DELETE` sur `utilisateur`, `reinitialisation_mdp`, `appareil` et les tables de notifications. La mise à jour des colonnes Auth est permise. Vérifier l’accès de ce rôle avec le profil ignoré `backend/.env.neon-app` et un mot de passe communiqué par Ghizlane. Aucun changement de droits, de schéma ou de données n’a été effectué.

Comptages utiles à l’intégration · 6 comptes académiques (1 admin, 2 professeurs, 3 étudiants), 2 groupes, 4 modules, 3 affectations, 1 séance et 1 demande d’attestation. Notes, absences, cours, emploi du temps, réinitialisations, appareils et notifications sont vides lors du relevé. Le catalogue détaillé du test est conservé localement pour la recette.

Une colonne EF-05 manquante bloque le login sur la branche Auth/Push. Une table EF-06 ou EF-38 manquante rend uniquement le service correspondant indisponible une fois EF-05 présent. Les améliorations de droits et d’index s’examinent séparément du diagnostic de structures absentes.

## Procédure initiale de création d’une base de recette

Procédure proposée le 3 décembre 2026 pour une base d’intégration alimentée par des données fictives. Chaque développeuse conserve sa configuration locale. Express garde l’authentification actuelle à trois rôles. Neon héberge uniquement PostgreSQL. Le forfait Free indique 1 Go de stockage et 100 CU-heures par projet et par mois, avec suspension après cinq minutes d’inactivité. [Forfaits Neon](https://neon.com/docs/introduction/plans)

## 1. Créer et préparer la base

1. Dans la Neon Console, choisir l’organisation de l’équipe, le plan **Free** et **New Project**. Proposition de nom · `university-life-integration`. Choisir la région la plus proche de l’hébergement d’Express et sélectionner PostgreSQL 17 si disponible pour reproduire la version de recette. Utiliser la branche de partage et une base `university_life`. Une branche d’essai séparée peut servir aux migrations si le projet contient déjà des données fictives communes. [Console Neon](https://neon.com/docs/get-started/signing-up)
2. Dans **Connect**, sélectionner cette branche, cette base et son propriétaire. Désactiver **Connection pooling** pour relever le nom DNS direct et le port `5432`. Garder la connexion et les mots de passe dans le coffre de l’équipe. Les autres membres utilisent l’API Express pour les essais fonctionnels. Toute personne ayant besoin d’un accès SQL reçoit un rôle personnel aux droits adaptés. [Connexion Neon](https://neon.com/docs/connect/connect-from-any-app)
3. Ouvrir un terminal PowerShell dédié et partir de la racine du dépôt. Utiliser `psql` avec validation complète. Sous Windows, fournir le fichier PEM officiel de l’autorité utilisé par Neon, ISRG Root X1. `-W` demande le mot de passe du propriétaire de manière interactive. Le fichier PEM public approuvé est indépendant du certificat HTTPS local d’Express. [TLS Neon et autorités de confiance](https://neon.com/docs/connect/connect-securely)

```powershell
$env:PGSSLMODE = 'verify-full'
$env:PGSSLROOTCERT = '<chemin-absolu-vers-le-PEM-public-ISRG-Root-X1>'
$neonHost = '<nom-DNS-direct-copie-depuis-Connect>'
$ownerRole = '<role-proprietaire>'
psql -h $neonHost -p 5432 -U $ownerRole -d university_life -W -v ON_ERROR_STOP=1 -c '\conninfo'
```

4. Dans une base vide uniquement, et après vérification du nom de base et de l’hôte dans `\conninfo`, appliquer la migration officielle du dépôt. Pour un schéma existant, reprendre au premier fichier non appliqué selon le relevé des migrations. La numérotation des trois contrats suivants relève de Ghizlane. Pour la branche Auth/Push intégrale, appliquer le DDL officiel EF-05/06/38 et ses droits avant de démarrer cette révision d’Express. La [recette des migrations](coordination-postgresql.md#validation-avant-activation) précise les étapes et la création des comptes fictifs.

```powershell
psql -h $neonHost -p 5432 -U $ownerRole -d university_life -W -v ON_ERROR_STOP=1 --single-transaction -f backend/migrations/001_schema.sql
```

5. Créer `ul_integration_app` comme rôle `LOGIN` **par SQL** pour lui attribuer des droits par objet. Utiliser un mot de passe aléatoire provisoire fourni par le coffre dans une session propriétaire privée. Neon demande un mot de passe en clair pour la création SQL. Une fois le rôle créé, réinitialiser son mot de passe dans Neon Console pour obtenir le secret effectif, absent de la requête SQL de création. Le compte propriétaire reste réservé à l’équipe chargée des migrations. Les rôles créés par défaut dans la Console héritent de `neon_superuser`. [Rôles et rotation Neon](https://neon.com/docs/manage/roles#set-a-first-password-on-a-role-created-with-sql)

## 2. Droits métier pour Express

Appliquer les [droits Auth/push](coordination-postgresql.md#droits-auth-et-push) selon la révision d’Express et les migrations déjà appliquées. Avec `origin/main` seul, commencer par `CONNECT`, `USAGE`, `SELECT` sur `utilisateur` et `UPDATE(mot_de_passe)`. Pour exercer aussi les routes admin et professeur déjà versionnées, compléter les droits du même rôle après `001_schema.sql`.

```sql
GRANT SELECT ON public.filiere, public.semestre, public.module,
  public.groupe, public.affectation, public.professeur, public.etudiant,
  public.seance, public.note, public.absence, public.cours TO ul_integration_app;

GRANT INSERT, UPDATE, DELETE ON public.filiere, public.semestre, public.module,
  public.groupe, public.affectation TO ul_integration_app;
GRANT UPDATE (id_groupe) ON public.etudiant TO ul_integration_app;
GRANT INSERT, UPDATE ON public.note TO ul_integration_app;
GRANT INSERT, DELETE ON public.absence, public.cours TO ul_integration_app;

GRANT USAGE ON SEQUENCE public.filiere_id_filiere_seq,
  public.semestre_id_semestre_seq, public.module_id_module_seq,
  public.groupe_id_groupe_seq, public.affectation_id_affectation_seq,
  public.note_id_note_seq, public.absence_id_absence_seq,
  public.cours_id_cours_seq TO ul_integration_app;
```

Ce périmètre correspond aux dépôts métier actuellement versionnés. Les futurs dépôts étudiant, gestion des comptes et notification interne demanderont la validation de leurs propres écritures et séquences. Le rôle d’Express reste distinct du rôle de peuplement. Les PDF restent sur le stockage d’Express, et la base conserve leurs métadonnées. Pour la recette partagée des uploads, utiliser une seule instance Express avec son répertoire de fichiers, configurée par la personne qui héberge l’API.

Les blocs `GRANT` du guide et de la fiche de coordination ont été exécutés sur le schéma de recette PostgreSQL 17, dans une transaction annulée après vérification.

## 3. Démarrer le backend avec un profil séparé

Sous Windows, créer `%LOCALAPPDATA%/UniversityLife/neon/.env.neon` à partir de ce modèle. Laisser la configuration `backend/.env` locale en place. Dans les noms d’exemple, remplacer chaque valeur entre chevrons. Choisir une API HTTPS accessible au client, dont le certificat correspond au nom utilisé par Flutter. La première recette peut laisser la récupération SMTP et Firebase désactivées.

```dotenv
PGHOST=<nom-DNS-direct>
PGPORT=5432
PGDATABASE=university_life
PGUSER=ul_integration_app
PGPASSWORD=<secret-Neon-depuis-le-coffre>
PGSSLMODE=verify-full
HOST=127.0.0.1
PORT=3011
AUTH_WEB_ORIGINS=https://<hote-web>:8443
TLS_CERT_FILE=<chemin-absolu-du-certificat-serveur-HTTPS>
TLS_KEY_FILE=<chemin-absolu-de-sa-cle-privee>
```

Dans un nouveau terminal réservé à ce profil, vérifier que le processus Node ne reçoit pas déjà de variables `PG*`, `HOST`, `PORT`, `AUTH_*` ou `TLS_*` contradictoires. Les variables existantes sont prioritaires sur `--env-file`. Les accès d’écriture doivent rester dirigés vers la base d’intégration autorisée.

```powershell
Set-Location backend
$profil = Join-Path $env:LOCALAPPDATA 'UniversityLife/neon/.env.neon'
npm ci
node "--env-file=$profil" scripts/check-postgres.js
node "--env-file=$profil" src/server.js
```

Depuis un client, viser l’URL HTTPS d’Express avec `API_BASE_URL`. Si l’API doit être joignable hors de la machine, choisir l’interface et le proxy HTTPS de l’équipe. `127.0.0.1` convient à une API locale ou à un proxy sur la même machine. Une instance Express séparée conserve ses propres sessions en mémoire. Après un redémarrage, se reconnecter. Revenir au profil de développement en arrêtant cette instance et en relançant `npm start` avec l’environnement local.

## 4. TLS et démarrage avec le rôle applicatif

Sur PostgreSQL 17 local, le pilote verrouillé avec `PGSSLMODE=verify-full` a exécuté un `SELECT` sur une connexion TLS vérifiée. Il a rejeté le certificat lorsque son autorité de test était absente et lorsque le nom d’hôte ne correspondait pas au certificat.

- `loadPostgresConfig` dans `backend/src/config/env.js` lit les paramètres `PG*` séparés et `createPool` dans `backend/src/db/pool.js` les passe au pilote `pg`. La configuration actuelle ignore `DATABASE_URL`. Dans la version verrouillée `pg 8.23.1`, `PGSSLMODE=verify-full` active TLS avec la chaîne de confiance Node et la vérification du nom DNS. Le pilote reprend le nom `PGHOST` pour SNI. Le chemin `PGSSLROOTCERT` réglé plus haut sert à `psql`. Pour un environnement Node avec une autorité supplémentaire réellement requise, fournir un PEM approuvé via `NODE_EXTRA_CA_CERTS` au démarrage ou un futur paramètre `ssl.ca` explicite. [TLS de node-postgres](https://node-postgres.com/features/ssl)
- Express applique `PGSSLMODE=verify-full` à Neon avec `ssl: { rejectUnauthorized: true }`. `PGCHANNELBINDING=prefer` active `enableChannelBinding` lorsque le serveur le propose. Le profil PostgreSQL local peut rester sans TLS. Les tests contrôlent le refus d’un mode TLS insuffisant et d’un rôle propriétaire dans la configuration du serveur. [Paramètres SSL et channel binding](https://node-postgres.com/features/ssl)
- Une fois la base autorisée et créée, vérifier `\conninfo` côté `psql`, puis `SELECT 1` et la connexion à l’application avec le rôle limité. Côté Express, vérifier le login et `/api/auth/me`, une lecture métier et une écriture fictive autorisée. Refaire le premier essai après une période d’inactivité. Le pool actuel attend une connexion au plus trois secondes. Ajuster la durée uniquement si les mesures de reprise le justifient. Pour une preuve TLS côté Neon, `pg_stat_ssl` voit le lien proxy–compute, tandis que `\conninfo` voit le lien client–proxy. [Vérification TLS sur Neon](https://neon.com/docs/connect/connect-securely#check-that-a-connection-is-encrypted)
- Garder l’endpoint direct pour débuter et pour les migrations. Un endpoint mutualisé `-pooler` peut servir ensuite après validation des requêtes et transactions, notamment les verrous EF-06 et EF-38. Le pool Neon fonctionne en mode transaction. [Pooling Neon](https://neon.com/docs/connect/connection-pooling)

Dans le projet partagé, le relevé du schéma et des droits est terminé. La vérification du démarrage avec `backend/.env.neon-app` et de la reprise après inactivité attend le mot de passe distinct du rôle applicatif.
