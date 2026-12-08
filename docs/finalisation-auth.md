# University Life — Finalisation de l’architecture et d’Auth

## Livraison du 7 décembre au soir

La connexion distante à Neon est vérifiée en lecture seule. `psql` a vérifié le nom d’hôte, le certificat et le channel binding obligatoire. Le pool Express a vérifié le serveur en TLS 1.3 et exécuté `SELECT 1`. `002–006` sont présents. Le DDL officiel et le code Auth/Push ont également passé la recette avec le rôle limité sur la base locale S5. Le mot de passe du rôle `university_life_app` est indisponible ce soir. [Relevé Neon](postgresql-neon.md)

Le flux Web utilise la réception du marqueur FCM et l’affichage par le worker. Chrome a livré un push réel alors que l’onglet de recette était masqué et `showNotification` a réussi. Le bandeau système et l’ouverture par appui restent à observer. Les deux nouveaux tests couvrent le contrat de notification Android/Web et le worker. Les suites Node et PostgreSQL Push passent à **91/91** et **5/5**.

## Recette du 7 décembre 2026

`fix/auth-completion` et `origin/main` partent de `9a947ec`. La PR 13 apporte le DDL officiel EF-05/06/38, les droits et le modèle de notification individuelle. Le replay `001–006` sur PostgreSQL 17 avec un rôle applicatif et le seed S5 local valide le contrat Auth de trois rôles. Les anciens comptes de la fixture restent inchangés et éligibles à la connexion ordinaire. Voir [coordination](coordination-postgresql.md).

Express exige pour Neon `PGSSLMODE=verify-full`, refuse le profil propriétaire pour son service normal et accepte `PGCHANNELBINDING=prefer`. Les seeds rejettent les hôtes distants. L’outil d’audit ouvre une transaction en lecture seule et limite les résultats au catalogue, aux droits et aux agrégats. [Profil et procédure](postgresql-neon.md)

Les sessions sont restaurables après rechargement de Flutter ou Chrome tant que le serveur garde sa mémoire. Les tests rejouent le refus des sessions invalidées, la barrière du mot de passe temporaire et la dégradation Auth quand PostgreSQL est indisponible. La persistence d’une session après redémarrage du processus Express demanderait un stockage partagé propre aux sessions et un contrat approuvé.

**Recette locale** · 89 tests Node, 12 tests PostgreSQL Auth, 5 tests PostgreSQL Push, 83 tests Flutter et zéro vulnérabilité remontée par npm audit. Builds Android et Web réussis. L’analyse Flutter signale toujours l’import inutilisé dans `lib/features/admin/attestations/screens/attestations_screen.dart`. Sur `003` et `005` officiels, EF-06 révoque le premier lien à la création du deuxième, expire après 900 secondes et permet une seule consommation concurrente. Le relais SMTP réel reste indisponible. Le parcours local STARTTLS historique constitue une preuve distincte. [Démonstration et repli local](soutenance.md)

## Reprise du 3 décembre 2026

`origin/main` reste à `ed9f29e` et contient le Lot 1. Les modules métier des trois membres correspondent aux contributions déjà fusionnées. Le worktree local Auth contient les Lots 2, 3 et 4 en cours de revue. La [recette d’intégration](integration-globale.md) décrit la couverture actuelle. Le [document de Ghizlane](coordination-postgresql.md) précise les contrats SQL et l’ordre de déploiement. Le [guide Neon](postgresql-neon.md) prépare une base d’intégration indépendante.

### Résultats rejoués

| Vérification | Résultat courant |
| --- | --- |
| Node et PostgreSQL | **88/88** Node, **12/12** Auth, **5/5** push. Les suites qui modifient les comptes et appareils utilisent une nouvelle base Auth sur le port 55508. |
| Flutter | **83/83**. Le test de redirection professeur reçoit des providers de test via l’assemblage de l’application. Les providers métier de production restent ceux du module. L’analyse conserve l’avertissement préexistant d’import inutilisé dans les attestations admin. |
| Dépendances et builds | `npm ci` sur une copie neuve installe **235 paquets**. `npm audit --omit=dev` **0**. Le verrou Flutter a été résolu avec `--offline --enforce-lockfile`. Builds Android debug x86_64 et Web passés avec les paramètres Firebase existants, dans une copie locale. |
| Intégration | Schéma candidat validé sur base vide et peuplée. Auth temporaire, notes, absences, dépôt PDF, lecture de séance, demande et sécurité testés jusqu’aux routes disponibles. |
| Moteurs et outils | Node 22.16.0, npm 10.9.2, PostgreSQL 17.12, Flutter 3.47.9/Dart 3.13.7, JBR OpenJDK 25.0.4, Gradle 9.3.1 et NDK 28.2.13676358. |

### Vérification et message technique à Ghizlane

La [candidate EF‑05, EF‑06 et EF‑38](examples/ef05-ef06-ef38-candidate.sql) est indépendante des migrations officielles. Appliquer d’abord `backend/migrations/001_schema.sql`, vérifier le type `public.utilisateur.id_utilisateur` puis tester la candidate dans une copie. Exécuter la candidate en UTF‑8 dans une seule transaction avant de déployer la version Auth. Le script a été appliqué sur une base vide et sur une base reproduisant le schéma officiel avec les six comptes fictifs du seed. Les six comptes sont restés présents et tous ont conservé la valeur ordinaire après application. Les trois rôles ont ensuite été testés en mode temporaire. Les adaptateurs Auth, récupération et push ont lu le schéma obtenu.

| Structure | Contrat et raison |
| --- | --- |
| `utilisateur.changement_mdp_requis` | `BOOLEAN NOT NULL DEFAULT FALSE`, protège les comptes ordinaires existants. Une création ou réinitialisation administrative temporaire écrit le hash et `TRUE` ensemble. Un changement ou reset réussi écrit le hash et `FALSE` ensemble. |
| `reinitialisation_mdp` | Identité `BIGINT`, FK `INTEGER` vers utilisateur, empreinte SHA‑256 `CHAR(64) UNIQUE`, horodatages de création, expiration, consommation et révocation. Index partiel par utilisateur sur les jetons actifs. |
| `appareil` | Identité `BIGINT`, FK `INTEGER`, UUID d’installation et jeton FCM uniques, plateforme limitée à Android/Web, état actif et dates. Index partiel par utilisateur actif. |

Le rôle Auth doit lire ces trois tables. Limiter les écritures Auth dans `utilisateur` à `mot_de_passe` et au drapeau, accorder `INSERT` pour les deux nouvelles tables et limiter leurs mises à jour aux dates d’utilisation/révocation du reset et aux champs d’association, d’activité et de statut de l’appareil. La fixture teste ces droits avec un rôle dédié. Les DDL de la candidate ne changent aucun rôle. Les FK utilisent la politique PostgreSQL par défaut. La suppression d’un utilisateur référencé reste bloquée tant que les références existent. Ghizlane doit décider de la conservation des preuves et du nettoyage des appareils avant d’autoriser une suppression. Prévoir la sauvegarde et le contrôle des droits avant application sur la base commune.

### Reproduire l’environnement

- **Backend** · Depuis `backend/`, exécuter `npm ci`. Configurer les variables PostgreSQL du rôle applicatif, les origines HTTPS et les chemins TLS dans un fichier ignoré. Utiliser une base jetable pour les suites PostgreSQL. Préparer `.env.auth-test` avec `npm run db:auth-test:setup`, appliquer la fixture push à cette seule base puis lancer `npm test`, `npm run test:auth:postgres` et `npm run test:push:postgres`.
- **Flutter** · Utiliser le SDK de l’équipe, exécuter `flutter pub get --enforce-lockfile`, `flutter analyze --no-pub` et `flutter test --no-pub`. Pour Firebase, utiliser les configurations publiques locales avec `--dart-define-from-file`. La procédure Web exige HTTPS à la racine, le worker et sa configuration locale. Voir [Configuration Firebase](#créer-et-configurer-le-projet-firebase).
- **Dépannage Windows** · Appeler le Dart du SDK Flutter par chemin complet si `dart` résout l’alias de `System32`. Flutter Doctor signale des licences Android encore à accepter sur ce poste et une installation Visual Studio incomplète. Les builds Android et Web ont abouti avec le SDK déjà installé. La cible Windows reste hors de ces essais.
- **TLS local** · Le certificat actif expire le **10 décembre à 11 h 51**, heure de Casablanca. Un candidat de renouvellement est préparé dans `%LOCALAPPDATA%/UniversityLife/integration-tls/renewal-candidate` jusqu’au **2 janvier 2027**. Le contrôle de nom avec le certificat explicite a réussi pour `localhost` et `10.0.2.2`. Il couvre aussi `127.0.0.1`. Planifier ensemble le remplacement côté backend/Web, l’approbation du certificat public côté Chrome et la recompilation du build Android de debug avec le certificat de test. Garder la validation TLS active. Les services déjà en cours démarrent avec leur configuration établie.
- **SMTP** · Aucun des cinq paramètres requis n’est fourni dans les configurations backend contrôlées. Conserver le relais réel et l’expéditeur vérifié dans l’environnement local, puis réaliser un test de boîte académique contrôlée. Le parcours PostgreSQL et STARTTLS avec un collecteur local constitue la preuve historique. Voir [Configurer et vérifier SMTP](#configurer-et-vérifier-smtp).

Le rapport de test Firebase, le suivi et l’audit de mission sont conservés dans le dossier de travail. Les anomalies métier et les tâches à transmettre figurent dans [la recette d’intégration](integration-globale.md).

Le 2 décembre 2026, `origin/main` pointe sur `ed9f29e1246f321cc5ec78fdf7a4d051c5cd29d9`, fusion de la PR #12. Le commit `9625e7adc6468b20d3b606f4c557c3735581a7ff` du Lot 1 est un ancêtre de cette référence. C’est la seule évolution de `main` depuis le commit audité `49e1070`. Les branches distantes des trois modules sont aux références déjà examinées. Le travail se trouve dans le worktree `auth-completion`, sur `fix/auth-completion`.

Les références de portée sont le cahier des charges v1.0, les maquettes UX/UI v2 et le dictionnaire des tables. Le rapport du 2 décembre, sa matrice et ses annexes décrivent l’état antérieur. Les routes et leurs clients ont été vérifiés dans `ed9f29e`. Les transports, exemples et validations du Lot 1 restent documentés dans [le rapport du Lot 1](lot-1-session-http.md) et [les exemples Dart](examples/session_http.dart).

| Composants vérifiés | Rôle actuel |
| --- | --- |
| `lib/app.dart`, `lib/core/navigation/app_router.dart` | Assemblent le fournisseur et le client partagé. Le routeur décide de l’espace à partir de la session serveur. |
| `lib/core/config/app_config.dart`, `lib/core/network/`, `lib/core/storage/session_token_store.dart` | Configurent `API_BASE_URL`, Dio, les transports natif et Web et le stockage natif du Bearer par origine. |
| `lib/features/auth/providers/auth_provider.dart`, `models/auth_session.dart`, `services/auth_service.dart`, `services/http_auth_service.dart` | Portent respectivement les transitions d’état, la session publique, le contrat de service et les requêtes de login, restauration et rotation. |
| `backend/src/server.js`, `backend/src/config/env.js`, `backend/src/db/pool.js`, `backend/src/app.js` | Démarrent HTTPS ou Express derrière le proxy configuré, valident l’environnement, construisent le pool et montent les routeurs. |
| `backend/src/modules/auth/` | Responsable des endpoints, de la politique de mot de passe, d’Argon2id, de la lecture de l’utilisateur et du registre de sessions en mémoire. |
| `backend/src/middleware/authenticate.js`, `authorize.js`, `csrf-protection.js`, `auth-rate-limit.js`, `error-handler.js` | Vérifient la session et le rôle, protègent le transport d’écriture, limitent les opérations Auth et normalisent les erreurs publiques. |
| `backend/migrations/`, `backend/test/`, `backend/integration/`, `test/features/auth/`, `test/core/network/` | Contiennent respectivement le schéma, les tests Node, la fixture PostgreSQL, les tests de navigation et de formulaires et les tests du contrat HTTP Flutter. |

## Lot 2 — Authentification

### EF-05 — Changement obligatoire

Le contrat retenu est `public.utilisateur.changement_mdp_requis BOOLEAN NOT NULL DEFAULT FALSE`. Les deux lectures Auth exposent ce booléen au service. L’adaptateur et les tests utilisent le nom physique confirmé.

| Événement | Valeur attendue |
| --- | --- |
| Compte ordinaire existant ou nouveau | `FALSE` |
| Compte identifié comme temporaire, création ou réinitialisation administrative avec un mot de passe temporaire | `TRUE` |
| Changement réussi ou réinitialisation sécurisée par lien | `FALSE` |

L’écriture compare l’identifiant, le hash précédent et le booléen lu. L’application contrôle `rowCount === 1`. Zéro ligne déclenche `409 PASSWORD_UPDATE_CONFLICT`. Après succès, Auth révoque les anciennes sessions et renvoie l’utilisateur à la connexion.

```sql
UPDATE public.utilisateur
SET mot_de_passe = $3, changement_mdp_requis = FALSE
WHERE id_utilisateur = $1 AND mot_de_passe = $2
  AND changement_mdp_requis = $4
```

| Opération | Contrat pour une session temporaire |
| --- | --- |
| `POST /api/auth/login`, `GET /api/auth/me` | 200 avec `passwordChangeRequired: true` à la racine. Le champ est absent pour un compte ordinaire. |
| Route métier soumise à `authenticate` | 403 `PASSWORD_CHANGE_REQUIRED`, avant le contrôle de rôle. |
| `POST /api/auth/change-password` | Ancien mot de passe, politique existante, 204 et révocation des sessions en cas de succès. |
| `POST /api/auth/logout` | 204 et révocation de la session présentée. |

Flutter impose le formulaire au login et à la restauration, bloque le retour vers un espace et permet la déconnexion. Argon2id et les transports Bearer et cookie du Lot 1 sont réutilisés. La fixture Auth contient un compte ordinaire et un compte temporaire par rôle, avec les droits de lecture de la table et de mise à jour des deux colonnes de mot de passe.

**Prérequis de livraison.** Ghizlane reste responsable de la migration officielle, de l’inventaire des comptes temporaires, des droits SQL et de l’écriture administrative du drapeau à la création ou à une réinitialisation temporaire. La version de `main` vérifiée en lecture sur GitHub est `ed9f29e`. Une copie de `001_schema.sql` dans le cluster jetable confirme l’absence de la colonne. Le dépôt remonte une erreur de schéma sur `42703` et la connexion ou une lecture de session valide renvoie `503 AUTH_UNAVAILABLE`. Appliquer et valider la migration dans `main` avant la publication de cette contribution. L’API métier actuelle de l’étudiant reste publique et les contrôles de propriété restent à valider avec les membres concernés.

### EF-06 — Récupération par lien

**Contrat API validé.** Les requêtes utilisent HTTPS, JSON, le contrôle d’origine et l’en-tête `X-Session-Transport` du Lot 1. Une session est facultative. Les réponses portent `Cache-Control: no-store`. Une réinitialisation Web réussie efface le cookie.

| Endpoint | JSON envoyé | Réponse |
| --- | --- | --- |
| `POST /api/auth/password-recovery/request` | `{"email":"…"}` | 202 avec `{"message":"Si cette adresse est associée à un compte, un lien de récupération sera envoyé."}` pour une demande acceptée, adresse connue ou inconnue. |
| `POST /api/auth/password-recovery/reset` | `{"token":"…","newPassword":"…"}` | 204, ou 400 `INVALID_RESET_TOKEN` pour un lien invalide, révoqué, expiré ou consommé. |

Un JSON invalide entraîne 400, un mot de passe hors politique 422, une limite dépassée 429 avec `Retry-After`. La récupération désactivée répond `503 RECOVERY_UNAVAILABLE`. Par défaut, sur 15 minutes, les demandes ont deux compteurs indépendants de 20 par IP et 3 par adresse académique normalisée. La confirmation est limitée à 10 par IP. Les compteurs suivent la portée du processus Express actuel.

La [fixture EF-06](../backend/test/fixtures/auth/password-recovery.sql) crée `public.reinitialisation_mdp` uniquement dans `university_life_auth_test`. Elle définit une clé `BIGINT` générée, une FK de même type que `utilisateur.id_utilisateur`, l’empreinte `CHAR(64) UNIQUE NOT NULL`, les horodatages de création et d’expiration obligatoires et les dates d’utilisation et de révocation facultatives. Le script de préparation installe les deux fixtures dans le cluster isolé. Au démarrage, le backend vérifie le schéma et les droits de lecture si SMTP est configuré. La migration officielle et les privilèges de production restent à coordonner.

L’admission de la demande précède la recherche du compte et l’envoi. Le traitement asynchrone est borné à 32 opérations en mémoire du processus. Un redémarrage peut interrompre un envoi accepté. La transaction d’émission verrouille le compte, révoque les anciens jetons et insère l’empreinte SHA-256 hexadécimale d’un jeton de 32 octets aléatoires. L’expiration est calculée par PostgreSQL à 15 minutes. En cas d’échec d’envoi, le serveur révoque le jeton concerné et journalise un état générique. La consommation verrouille le même compte, contrôle de nouveau l’expiration et l’usage, enregistre Argon2id et remet le drapeau à `FALSE` dans la même transaction. Le service révoque les sessions après validation de la transaction.

`sendPasswordRecovery({to, url})` est injecté au service. Le serveur de production utilise Nodemailer et impose TLS. Les tests utilisent un collecteur local. Le lien ouvre `/#/reset-password?token=…` sur l’origine Flutter Web configurée. Son jeton reste dans le fragment côté navigateur et le formulaire retire celui-ci de la barre d’adresse après lecture. Flutter envoie le jeton et le nouveau mot de passe dans le corps HTTPS, puis revient à la connexion. Un lien ouvert depuis Android utilise ce même formulaire Web.

#### Configurer et vérifier SMTP

1. Choisir un fournisseur transactionnel. Pour Brevo, ajouter un domaine expéditeur contrôlé par le projet, installer les enregistrements DNS demandés et vérifier l’expéditeur. Utiliser un domaine que l’équipe administre, ou solliciter l’université pour configurer un expéditeur institutionnel. [SMTP transactionnel Brevo](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP)
2. Dans les paramètres SMTP de Brevo, créer une clé SMTP dédiée à l’environnement de test. Copier l’identifiant SMTP et stocker la clé dans l’environnement du backend ou son coffre de secrets. Désactiver le suivi et la réécriture de liens pour les messages de récupération. Garder le lien et le corps du message hors télémétrie applicative.
3. Renseigner `AUTH_SMTP_HOST=smtp-relay.brevo.com`, `AUTH_SMTP_PORT=587`, `AUTH_SMTP_USER` avec l’identifiant affiché, `AUTH_SMTP_PASSWORD` avec la clé et `AUTH_SMTP_FROM` avec l’expéditeur vérifié. Le port 587 exige STARTTLS. Le port 465 utilise TLS dès la connexion. [Options de transport SMTP](https://nodemailer.com/smtp)
4. Déployer Flutter Web sous HTTPS. Ajouter son origine dans `AUTH_WEB_ORIGINS` et la sélectionner dans `AUTH_RECOVERY_WEB_ORIGIN`. Démarrer le backend avec le schéma de récupération et les droits du rôle Auth. Une origine de récupération vide désactive la fonctionnalité.
5. Avec une boîte académique de test dont l’équipe contrôle la réception, utiliser « Mot de passe oublié », vérifier l’état de livraison chez le fournisseur, puis ouvrir le message dans la boîte réelle. Vérifier le lien, le nouveau mot de passe, la fermeture des anciennes sessions et le rejet de la deuxième utilisation. Examiner les signalements de quarantaine ou de rejet avec le titulaire de la boîte. [Journal de livraison Brevo](https://help.brevo.com/hc/en-us/articles/360021533839-Manage-your-transactional-logs-and-email-previews)

Le DNS public de `edu.uiz.ac.ma` annonce des MX Google. La réception dans une boîte précise reste à confirmer par l’étape 5. Le projet ne dispose pas encore d’un relais SMTP configuré ni d’une boîte universitaire de test accessible dans cette session. [Réponse DNS publique](https://dns.google/resolve?name=edu.uiz.ac.ma&type=MX)

## Lot 3 — Sécurité, dépendances et sessions

### Coordination des routes et des PDF

Le même serveur Express monte les espaces. `backend/src/app.js:43–68` applique le transport du Lot 1 aux routeurs professeur et admin. Les deux routeurs appellent `authenticate` puis `authorize`. Le client commun résout les requêtes sur l’origine HTTPS configurée, désactive les redirections et applique le Bearer ou le cookie selon la plateforme. Le refus du mot de passe temporaire profite aux routes utilisant ce middleware. Les contrôles de propriété restent dans les modules.

| Membre | Fichier et problème à corriger | Validation attendue |
| --- | --- | --- |
| Manar | `backend/src/modules/student/student.routes.js:13–117` contient des listes fictives et des demandes en mémoire, sans identité. Les clients dans `lib/features/student` créent leur propre Dio. | Raccorder les services au client partagé, monter auth et rôle, lire le compte depuis la session et filtrer SQL par propriétaire. Vérifier refus 401 et 403, puis visibilité du seul étudiant authentifié. |
| Laila | `lib/features/teacher/services/teacher_api_helper.dart:7` ne porte pas la session. `backend/src/modules/teacher/teacher.repository.js:56–70` limite les notes au module, avec un filtre de groupe incomplet. | Raccorder le transport. Vérifier les lectures et écritures sur deux groupes affectés à des professeurs distincts. |
| Ghizlane | `lib/features/admin/services/admin_api.dart:9–17` pointe vers le port 3000 et ses services utilisent les anciens chemins. La création de compte temporaire n’a pas d’endpoint métier disponible. | Injecter le client, adopter `/api/admin`, convenir du contrat EF-05 et vérifier un CRUD suivi du parcours de première connexion. |
| Laila, Manar et Ghizlane | `backend/src/app.js:73–80` sert `/uploads` statiquement. Les métadonnées du cours vivent dans `teacher.repository.js:289–333`. Le PDF d’attestation et sa route privée sont absents. | Valider les contrats de téléchargement pour cours et attestations. Autoriser par identité et affectation ou propriétaire, répondre en `application/pdf`, tester 401 sans session et 403 avec une autre session, puis retirer le montage public. |

Le client `SessionHttpClient.downloadPdf` accepte un chemin relatif sur l’origine authentifiée et valide le type de réponse. Le PDF d’exemple étudiant est public. L’accès direct à `/uploads` reste ouvert d’après le montage, et aucune route privée réelle n’est disponible à valider. La suppression du montage doit suivre la mise en service de ses remplaçants. Aucun changement n’a été apporté aux modules des autres membres.

### Dépendances et configuration

L’alerte initiale concerne la dépendance transitive `argon2 → cross-env → cross-spawn` sur Windows. Le verrou backend passe de 7.0.6 à 7.1.2 pour ce seul paquet, dans la plage existante de son parent. Argon2id et les dépendances directes conservent leurs versions. Le correctif a été installé avec `npm ci` puis testé. [Avis de sécurité](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [Version 7.1.2](https://github.com/moxystudio/node-cross-spawn/releases/tag/v7.1.2)

Flutter 3.47.9, Dart 3.13.7 et Android SDK 36 sont présents. Flutter Doctor signale un exécutable `dart` prioritaire hors SDK, des licences Android non acceptées et une installation Visual Studio incomplète. Chrome fonctionne. Le verrou officiel ne se résout pas strictement sur ce SDK, qui exige `test_api 0.7.12` au lieu de la version verrouillée et retire `listen`. La résolution et la génération des plugins sont faites dans la copie temporaire. Les fichiers `pubspec.lock` des worktrees sont préservés. La récupération de dépendances et les compilations dans cette copie ne constituent pas encore une installation reproductible depuis le verrou officiel.

### Sessions en exploitation

Les sessions opaques restent en mémoire d’un processus Node. Le TTL par défaut est de huit heures et le store borne son nombre d’entrées. Un redémarrage invalide les sessions, tandis que PostgreSQL conserve les données métier. Un seul processus convient à la démonstration. Un déploiement multi-instance requiert une décision ultérieure sur le partage d’état. Les suites existantes couvrent l’expiration, le changement de rôle ou de hash, les opérations concurrentes et l’indisponibilité PostgreSQL. Les tests du Lot 1 couvrent le 401 tardif d’une ancienne session, le 403, le réseau et les restrictions de redirection. Aucune nouvelle famille de jetons n’est introduite.

Contribution de dépendance proposée séparément : `fix(deps): update transitive cross-spawn`, « Corriger la dépendance transitive cross-spawn ». Les protections PDF et l’intégration du module étudiant restent à coordonner. Compter **4 à 8 h** côté infrastructure et validation commune après disponibilité des routes métier, hors développement des repositories et écrans.

## Lot 4 — Notifications push EF-38

L’infrastructure commune est dans `backend/src/modules/push/` et `lib/core/notifications/`. Express utilise l’identité de la session Auth. Flutter utilise le transport HTTPS commun et expose l’activation dans le menu Compte partagé. L’envoi est indépendant de l’écriture et de la lecture des notifications internes. Les modules métier peuvent appeler `app.locals.pushSender.sendToUser(userId)` après l’enregistrement d’une notification interne.

| Attribut de `public.appareil` | Contrat retenu |
| --- | --- |
| `id_appareil` | `BIGINT` généré, clé primaire |
| `id_utilisateur` | FK du même type que `public.utilisateur.id_utilisateur` |
| `identifiant_installation` | `UUID NOT NULL UNIQUE`, créé et persisté localement par installation |
| `jeton_fcm` | `TEXT NOT NULL UNIQUE`, réservé aux composants d’enregistrement et d’envoi |
| `plateforme` | `VARCHAR(20) NOT NULL`, valeur `android` ou `web` |
| `actif` | `BOOLEAN NOT NULL DEFAULT TRUE` |
| `date_creation`, `date_mise_a_jour`, `date_derniere_activite` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` |

### Contrat HTTP validé

| Endpoint | Corps et réponse |
| --- | --- |
| `GET /api/push/installations/{installationId}` | 200 avec `{installationId, platform, active}` et un `ETag` fort. 404 pour une installation absente ou liée à un autre compte. |
| `PUT /api/push/installations/{installationId}` | `{platform, fcmToken}`, avec `If-Match` pour une ligne existante. Renvoie la même forme et un nouvel `ETag`. 409 pour une association à un autre compte ou un jeton déjà utilisé, 412 pour une révision absente ou périmée sur une ligne existante. |
| `DELETE /api/push/installations/{installationId}` | Désactive uniquement la ligne liée au compte courant. 204 idempotent, y compris si elle est absente ou appartient à un autre compte. |
| `POST /api/auth/login` | Le corps accepte en option `pushInstallation: {installationId, revision}`. Après une authentification valide, la révision est comparée dans la transaction. Un transfert accepté prépare une liaison inactive et renvoie `pushInstallationRevision`. Le `PUT` suivant l’active. |
| `POST /api/auth/logout` | Le corps accepte en option `{installationId}`. La session est révoquée et sa liaison désactivée lorsque PostgreSQL est disponible. Un `ETag` est retourné si la liaison du compte a été retrouvée. |

Les opérations push exigent une session ordinaire. Les écritures reprennent les contrôles d’origine et de transport du Lot 1. L’API ne retourne ni jeton FCM ni identifiant du compte propriétaire. Le CORS expose `ETag` et accepte `If-Match`. Une configuration push indisponible donne 503 sur ses opérations authentifiées. Une réassociation impossible laisse la connexion Auth disponible. Si la révision locale est obsolète, le compte lié peut la récupérer avec le `GET`.

La création, le transfert et la désactivation sont sérialisés par installation dans PostgreSQL. Le renouvellement revérifie la session sous ce verrou et commande aussi une comparaison de révision. Une session déjà ouverte ne peut pas transférer l’installation d’un autre compte. Une déconnexion tardive est filtrée par l’identité de son compte. Un refus du fournisseur désactive seulement la destination exacte sélectionnée, si elle correspond toujours au compte, au jeton et à la version de l’envoi. Un retour tardif ne désactive donc pas le nouveau jeton. Les erreurs Firebase de type jeton invalide ou désinscrit désactivent la destination. Les autres erreurs restent non destructives.

Le nombre d’appareils d’un utilisateur est indépendant du nombre de sessions. La portée de sa révocation reste celle du registre de sessions Auth existant. Le serveur renvoie des compteurs agrégés à son appelant et n’imprime ni les erreurs brutes Firebase ni les jetons. L’enregistrement vérifie aussi l’unicité sous un verrou dérivé de l’empreinte du jeton, avant l’écriture, pour éviter une erreur de contrainte contenant le jeton. Garder la journalisation des paramètres SQL sensibles et celle des corps HTTP désactivées. Le titre et le texte visibles sont génériques. L’application ne met aucune information académique dans le payload. Au premier plan, elle présente un message générique pour la session enregistrée. En arrière-plan, Android et le worker Web affichent la notification FCM. Appuyer sur une notification ouvre l’application, où les données privées restent soumises à Auth.

### Créer et configurer le projet Firebase

1. Ouvrir Firebase Console avec le compte de l’équipe. Sélectionner **Ajouter un projet**, choisir un nom et vérifier l’identifiant du projet avant de le créer. Un projet réservé aux tests permet de distinguer les terminaux et les permissions de production. [Firebase Console](https://console.firebase.google.com/) · [Configurer Firebase pour Flutter](https://firebase.google.com/docs/flutter/setup)
2. Dans **Paramètres du projet → Général → Vos applications**, ajouter Android avec le package `com.example.university_life`. Télécharger `google-services.json` hors du dépôt. Dans le client qui correspond exactement à ce package, relever `client_info.mobilesdk_app_id` et `api_key[0].current_key`. Relever aussi `project_info.project_id` et `project_info.project_number`. L’application initialise Firebase via `FirebaseOptions` et n’a pas besoin de ce fichier au build.
3. Dans la même console, ajouter une application **Web** et copier les champs `apiKey`, `appId`, `messagingSenderId` et `projectId` de sa configuration publique. Dans **Cloud Messaging → Certificats Web Push**, générer une paire VAPID et relever la clé publique. Pour héberger Flutter sous HTTPS à la racine, placer la configuration Web publique dans `web/firebase-push-config.js` ou dans son équivalent au déploiement. Le fichier est ignoré par Git. [FCM Flutter et clé VAPID](https://firebase.google.com/docs/cloud-messaging/flutter/get-started)

   ```js
   self.universityLifeFirebasePushConfig = {
     apiKey: '<apiKey de l’application Web>',
     appId: '<appId de l’application Web>',
     messagingSenderId: '<messagingSenderId du projet>',
     projectId: '<projectId du projet>',
   };
   ```

4. Créer deux fichiers JSON locaux hors du dépôt pour les paramètres de compilation Flutter. Dans chacun, écrire les noms `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID`, `FIREBASE_API_KEY` et `FIREBASE_MESSAGING_SENDER_ID` avec les valeurs du client Android ou Web correspondant. Pour le Web ajouter `FIREBASE_WEB_VAPID_KEY`. Configurer aussi `API_BASE_URL` avec l’origine HTTPS et inclure l’origine Flutter Web dans `AUTH_WEB_ORIGINS` côté serveur. Lancer `flutter run -d <terminal> --dart-define-from-file=<android.json>` et `flutter build web --dart-define-from-file=<web.json>`. Servir `firebase-messaging-sw.js` et `firebase-push-config.js` à la racine du même site HTTPS. Les builds sans paramètres Firebase gardent les fonctions Auth et métier.
5. Activer **Firebase Cloud Messaging API v1** dans le projet Google Cloud associé. Donner à l’identité d’exécution du backend la permission `cloudmessaging.messages.create`, par exemple via `roles/firebasecloudmessaging.admin` pour le projet de test. En environnement hébergé, associer ce compte de service au runtime pour utiliser Application Default Credentials. En local, utiliser des ADC autorisés ou fournir `GOOGLE_APPLICATION_CREDENTIALS` avec le chemin du fichier du compte de service hors du dépôt. Garder la clé VAPID privée dans Firebase. [SDK Admin et ADC](https://firebase.google.com/docs/admin/setup) · [Droits IAM FCM](https://docs.cloud.google.com/iam/docs/roles-permissions/firebasecloudmessaging)
6. Renseigner `FIREBASE_PROJECT_ID` dans l’environnement Express et y conserver un `PUSH_REVISION_KEY` stable, généré aléatoirement sur 32 octets et encodé en hexadécimal. Dans PowerShell, `$env:PUSH_REVISION_KEY = node -p "require('node:crypto').randomBytes(32).toString('hex')"` prépare une clé éphémère pour un essai. En exploitation, conserver la clé dans le coffre de l’équipe. Appliquer le schéma EF-38 et accorder au rôle applicatif les droits de la fixture avant de démarrer le backend. [Envoi FCM HTTP v1](https://firebase.google.com/docs/cloud-messaging/send/v1-api)

### Valider la réception après configuration

1. Utiliser le nouvel AVD Google APIs ou un téléphone Android avec Google Play services, puis Chrome sur le site HTTPS. Se connecter avec des comptes fictifs. Dans le menu **Compte**, sélectionner **Activer les notifications** et accepter la permission système ou navigateur. Tester aussi le refus et le renouvellement après retour au premier plan. [Conditions Android et Web](https://firebase.google.com/docs/cloud-messaging/flutter/get-started)
2. Sur la fixture locale, vérifier le nombre de lignes actives par utilisateur et par plateforme. Déclencher `sendToUser` sur l’identifiant d’un compte de test via le backend de confiance. Vérifier le message générique en premier plan, en arrière-plan et à l’ouverture par appui. Refaire depuis le Web et Android. L’émetteur renvoie seulement les compteurs. Le contrôle SQL et le test de réception n’exigent pas d’afficher les jetons.
3. Renouveler le jeton d’un terminal de test, vérifier qu’un autre appareil du même compte reste actif, puis déconnecter et connecter un autre compte sur le même terminal. Confirmer l’isolation et la disponibilité des notifications internes en l’absence de Firebase.

Pour la vérification PostgreSQL locale, démarrer un cluster jetable et préparer `university_life_auth_test` via `npm run db:auth-test:setup`. Connecté à cette base en tant que propriétaire du cluster isolé, appliquer `backend/test/fixtures/push/schema.sql`, puis lancer `npm run test:push:postgres` depuis `backend/` avec le fichier `.env.auth-test` produit par la préparation. Les migrations officielles restent sous la responsabilité de l’équipe.

Après enregistrement du terminal, le bloc suivant déclenche un envoi de test depuis `backend/`. Renseigner `PUSH_TEST_USER_ID` avec l’identifiant du compte fictif et fournir les ADC, `FIREBASE_PROJECT_ID` et `PUSH_REVISION_KEY` à ce même processus.

```powershell
@'
import { loadPostgresConfig } from './src/config/env.js';
import { createPool } from './src/db/pool.js';
import { createPushRepository } from './src/modules/push/push.repository.js';
import { createFirebaseMessaging, createPushSender } from './src/modules/push/push.sender.js';

const db = loadPostgresConfig();
const local = ['127.0.0.1', 'localhost', '::1'];
if (!local.includes(db?.host) || db.database !== 'university_life_auth_test') {
  throw new Error('Utilisez la base PostgreSQL de test isolée.');
}
const id = Number(process.env.PUSH_TEST_USER_ID);
const key = process.env.PUSH_REVISION_KEY ?? '';
if (!Number.isSafeInteger(id) || id < 1 || !/^[0-9a-f]{64}$/i.test(key) || !process.env.FIREBASE_PROJECT_ID) {
  throw new Error('Vérifiez la configuration du compte et du projet de test.');
}
const pool = createPool(db);
try {
  const repository = createPushRepository(pool, Buffer.from(key, 'hex'));
  const messaging = createFirebaseMessaging(process.env.FIREBASE_PROJECT_ID);
  console.log(await createPushSender({ repository, messaging }).sendToUser(id));
} finally {
  await pool.end();
}
'@ | node --env-file=.env.auth-test --input-type=module
```

La résolution verrouillée utilise `firebase_core 5.2.0`, `firebase_messaging 17.1.0` et `firebase-admin 14.5.1`. Le worker utilise Firebase JS 13.3.0, comme le binding Dart Web installé. L’application Android cible le SDK de compilation existant et conserve le minimum Flutter de l’API 24. [Versions FlutterFire Messaging](https://pub.dev/packages/firebase_messaging/versions)

### Résultats EF-38 avant la mission de finalisation

| Vérification | Résultat |
| --- | --- |
| Express et PostgreSQL isolé | **5/5** scénarios push. Enregistrement Bearer et cookie, refus sans session, renouvellement, plusieurs appareils, isolement, déconnexion et accès concurrent. Le fournisseur est injecté pour simuler une réponse tardive, un jeton invalidé et une panne. |
| Auth existante | **88/88** tests Node, **12/12** tests PostgreSQL Auth, y compris EF‑05 et EF‑06. |
| Flutter | **82 réussites, 1 échec préexistant**. Les deux tests ajoutés valident le transport et l’association liée au login et au logout. Le test professeur passe seul avec `API_BASE_URL`. L’analyse conserve un avertissement d’import inutilisé dans le module admin. |
| Dépendances | Installation verrouillée de Firebase Admin et de FlutterFire confirmée. `npm audit` signale **0 vulnérabilité**. `flutter pub get --offline --enforce-lockfile` est passé dans la copie. |
| Compilations | APK debug Android x86_64 et build Web réussis. La plateforme SDK Android 34 a été installée pour compiler les plugins, sans changement du SDK cible de l’application. |
| Chrome HTTPS sans projet Firebase | Connexion étudiante avec le backend normal et PostgreSQL isolé. Aucun appel aux routes push et aucun worker de messaging enregistré. |
| Terminal Android | Nouvel AVD `UL_FCM_API_36`, profil Pixel 7, Android 36 Google APIs x86_64, image révision 7 vérifiée contre le manifeste officiel. Démarrage terminé et Google Play services 25.26.35 activé et en cours d’exécution. La configuration de `UL_Auth_API_36` a conservé la même empreinte. |
| APK sans projet Firebase | Installation sur `UL_FCM_API_36`, connexion étudiante à l’API HTTPS avec PostgreSQL isolé, menu Compte sans activation push et déconnexion vérifiés. |

La réception FCM réelle reste à vérifier sur Android et Web à partir du projet de test de l’équipe, avec ses applications enregistrées, sa clé VAPID publique et ses ADC côté backend. La fixture valide le stockage et les transitions de session. Le fournisseur injecté valide les traitements de succès ou d’erreur côté serveur. Le déploiement sur la base commune dépend de la migration officielle `public.appareil` et du schéma Auth du Lot 2.

## Lot 5 — Intégration et livraison

| Scénario | État et dépendance |
| --- | --- |
| A — Compte et première connexion | Parcours Auth temporaire vérifié sur fixture. La création administrative et le raccordement au schéma officiel restent à valider. |
| B — Notes | Bloqué pour le partage. La lecture étudiant reste fictive. Laila et Manar doivent valider publication, lecture et isolation de groupe. |
| C — Absences | Bloqué pour la chaîne. Manquent l’écriture admin des séances et la lecture étudiante des absences réelles. |
| D — PDF de cours | Bloqué pour la diffusion privée. Attendre la lecture autorisée et la suppression du montage statique après tests. |
| E — Planning | Bloqué. Écriture admin des séances absente et planning étudiant fictif. |
| F — Attestation | Bloqué. Demande mémoire et pas de traitement admin avec document privé disponible. |
| G — Notifications | Bloqué. Attendre persistance, ciblage, lecture et infrastructure de push si retenue. |
| H — Sécurité et persistance | Partiel. Auth, révocation, expiration et indisponibilité PostgreSQL couverts par les suites. Rejouer les trois espaces avec des données privées après raccordement. |

Les vérifications finales A–H requièrent les résultats réels de chaque étape. Les doubles des tests d’Auth valident les règles du contrat, et les parcours métier encore fictifs restent incomplets. Après la fusion des contributions, prévoir **4 à 6 h** pour la validation Android et Web, une installation depuis un clone propre et une répétition avec des comptes fictifs dédiés. Une future contribution `docs: record cross-role acceptance evidence` pourra joindre ces preuves à la PR « Valider les parcours entre les espaces ».

## Vérifications historiques des Lots 2 et 4

| Vérification | Résultat |
| --- | --- |
| `npm ci`, `npm test`, `npm audit` | 107 paquets installés, **88/88** tests Node et **0 vulnérabilité** signalée. |
| `npm run test:auth:postgres` | **12/12** sur PostgreSQL 17.12 isolé. Trois rôles temporaires par Bearer et cookie sur HTTPS direct. Les scénarios de récupération passent via Express avec terminaison TLS simulée, PostgreSQL et un expéditeur injecté. |
| Contrats SQL | `SELECT 1` réussi sur la fixture. La préparation sur un second cluster neuf crée six comptes, dont trois temporaires, et la table de récupération vide. Sur la copie du schéma officiel, absence du drapeau, diagnostic de migration EF-05 et réponse Auth `503 AUTH_UNAVAILABLE` confirmés. |
| `flutter test --no-pub` | **80 réussis, 1 échec préexistant**. Le test professeur passe seul avec `API_BASE_URL` (**1/1**). Le test de récupération couvre la demande, le retrait du jeton dans la route et le retour à la connexion. |
| `flutter analyze --no-pub` | Un avertissement préexistant d’import inutilisé dans `lib/features/admin/attestations/screens/attestations_screen.dart:3`. |
| Compilations Flutter | APK debug Android x86_64 et compilation Web réussis dans la copie de validation. Elle utilise la résolution de dépendances Flutter déjà décrite dans le Lot 3. |
| Android EF-05 | **3/3** sur `UL_Auth_API_36`. Connexion temporaire, restauration Bearer après redémarrage de l’application, retour système bloqué, déconnexion temporaire, changement, reconnexion avec le nouveau mot de passe et déconnexion. |
| Chrome EF-05 | **3/3**. Connexion temporaire, cookie HttpOnly et Secure, restauration après rechargement, blocage d’accès direct, déconnexion temporaire, changement et reconnexion avec le nouveau mot de passe. |
| Chrome EF-06 et SMTP local | Demande Web HTTPS `202`, message remis au relais local par Nodemailer sous STARTTLS, ouverture du lien, retrait du jeton de l’adresse et enregistrement via le formulaire `204`. Le backend normal retrouve le compte avec le nouveau mot de passe et le drapeau à faux. |

Le cluster de test écoutait uniquement sur `127.0.0.1:55495`. Les essais HTTPS utilisent un certificat généré pour la boucle locale et approuvé pour ces connexions. La base commune est hors du périmètre de validation. La mise en service dépend des migrations officielles EF-05 et EF-06, d’un essai de réception en boîte universitaire et de la configuration Firebase suivie d’un essai de réception FCM.

## Fichiers de contribution

- `README.md`
- `backend/.env.example`
- `backend/README.md`
- `backend/integration/auth-fixture.js`
- `backend/integration/auth.postgres.js`
- `backend/integration/password-recovery.postgres.js`
- `backend/package-lock.json`
- `backend/package.json`
- `backend/scripts/setup-auth-test-db.js`
- `backend/src/app.js`
- `backend/src/config/env.js`
- `backend/src/middleware/auth-rate-limit.js`
- `backend/src/middleware/authenticate.js`
- `backend/src/middleware/error-handler.js`
- `backend/src/modules/auth/auth.controller.js`
- `backend/src/modules/auth/auth.repository.js`
- `backend/src/modules/auth/auth.routes.js`
- `backend/src/modules/auth/auth.service.js`
- `backend/src/modules/auth/auth.validation.js`
- `backend/src/modules/auth/password-recovery.mailer.js`
- `backend/src/modules/auth/password-recovery.repository.js`
- `backend/src/modules/auth/password-recovery.service.js`
- `backend/src/server.js`
- `backend/test/auth.http.test.js`
- `backend/test/auth.persistence.test.js`
- `backend/test/fixtures/auth/password-recovery.sql`
- `backend/test/fixtures/auth/schema.sql`
- `docs/architecture.md`
- `docs/finalisation-auth.md`
- `lib/core/navigation/app_router.dart`
- `lib/core/navigation/app_routes.dart`
- `lib/features/auth/models/auth_session.dart`
- `lib/features/auth/providers/auth_provider.dart`
- `lib/features/auth/screens/change_password_screen.dart`
- `lib/features/auth/screens/forgot_password_screen.dart`
- `lib/features/auth/services/auth_service.dart`
- `lib/features/auth/services/http_auth_service.dart`
- `test/features/auth/auth_integration_test.dart`
- `test/features/auth/screens/forgot_password_screen_test.dart`

Le worktree `auth-completion` est sur la branche locale `fix/auth-completion`. Les 16 fichiers de la contribution précédente sont présents. Le `pubspec.lock` local était hors contribution du Lot 2. Les migrations et les modules métier sont gérés dans leurs contributions respectives.

### Fichiers modifiés pour le Lot 4

- `.gitignore`
- `android/app/src/main/AndroidManifest.xml`
- `backend/.env.example`
- `backend/integration/push.postgres.js`
- `backend/package-lock.json`
- `backend/package.json`
- `backend/src/app.js`
- `backend/src/middleware/error-handler.js`
- `backend/src/modules/auth/auth.controller.js`
- `backend/src/modules/auth/auth.routes.js`
- `backend/src/modules/auth/auth.service.js`
- `backend/src/modules/push/push.repository.js`
- `backend/src/modules/push/push.routes.js`
- `backend/src/modules/push/push.sender.js`
- `backend/src/server.js`
- `backend/test/fixtures/push/schema.sql`
- `docs/finalisation-auth.md`
- `lib/app.dart`
- `lib/core/network/session_http_client.dart`
- `lib/core/notifications/push_configuration.dart`
- `lib/core/notifications/push_installation_store.dart`
- `lib/core/notifications/push_notifications.dart`
- `lib/features/auth/services/http_auth_service.dart`
- `lib/features/auth/widgets/authenticated_space.dart`
- `pubspec.lock`
- `pubspec.yaml`
- `test/core/network/session_http_client_test.dart`
- `test/features/auth/auth_integration_test.dart`
- `web/firebase-messaging-sw.js`

Le verrou Flutter a conservé sa résolution locale du Lot 2 et ajoute les paquets Firebase. Les ressources propres à un projet Firebase et les clés restent hors des changements Git. Le Lot 4 reste local sur `fix/auth-completion`.

## Synthèse pour la soutenance

University Life partage une seule authentification HTTPS et un seul contrat de session. Flutter adapte le transport à Android et au navigateur. Express vérifie les rôles sur les routes protégées et relit PostgreSQL pour les comptes et la révocation. Le premier changement obligatoire ajoute une restriction serveur et une garde Flutter. Son activation sur la base de l’équipe dépend de la migration officielle de Ghizlane. Avant une démonstration de bout en bout, relier les trois espaces à leurs données privées et vérifier le téléchargement des documents avec leurs vrais contrôles d’accès.
