# University Life — Recette de soutenance du 8 décembre 2026

Le candidat assemble `main` à `68e14d3`, qui contient la PR nº 17, avec la PR professeur nº 14 à `9f8efcf` et la PR Auth/Push nº 16 à `026ab82`. La [recette du matin](integration-globale.md) décrit les résolutions. Le correctif de l’après-midi isole les fichiers des tests de sécurité PDF. Le code métier, les contrôles de groupe et les migrations officielles sont conservés.

La suite Node passe **143/143 sur huit exécutions parallèles successives**, puis **143/143 dans un clone propre**. L’incident reproduit comptait des fichiers d’un autre test et un fichier intermédiaire `.PDF.tmp` de Windows. La suite isole son dossier et compte les fichiers PDF de l’application. L’audit des dépendances npm de production n’a signalé aucune vulnérabilité. Le build Web de la démonstration et l’APK ARM64 avec certificat public de recette sont prêts. La connexion sur téléphone physique reste à valider.

## Démarrage depuis un clone propre

Utiliser le commit indiqué dans la PR d’intégration, Node 22.16 ou compatible, PostgreSQL 17 et la version Flutter utilisée par l’équipe. Exécuter `flutter pub get --enforce-lockfile` à la racine et `npm ci` dans `backend`. Les tests Flutter widgets se lancent avec `flutter test --no-pub`, sans injecter l’URL de l’API.

1. Démarrer un cluster PostgreSQL **local dédié**, lié à `127.0.0.1`. Dans `backend/.env.demo-owner`, renseigner `PGHOST=127.0.0.1`, le port du cluster, `PGDATABASE=postgres`, le compte d’administration local, son secret et `PGSSLMODE=disable`. Renseigner `TLS_CERT_FILE` et `TLS_KEY_FILE` avec les chemins absolus du certificat et de la clé locale. Le certificat doit couvrir `localhost` et `127.0.0.1`.
2. Placer `DEMO_SESSION_DATE=2026-12-11` dans ce profil puis, depuis `backend`, exécuter `node --env-file=.env.demo-owner scripts/prepare-local-demo.js`. Le script crée une base distincte, applique `001–007`, prépare un rôle applicatif limité, initialise les comptes et peuple les créneaux de la date choisie. Le profil généré `.env.demo-local` contient les valeurs de recette et reste ignoré par Git. Une relance du même profil conserve les données déjà préparées.
3. Démarrer l’API depuis `backend` avec `node --env-file=.env.demo-local src/server.js`. Vérifier `https://localhost:3015/health` en approuvant la racine publique de recette. Le rôle d’administration PostgreSQL sert à la création et à la migration. Le backend utilise le profil applicatif généré.
4. Depuis la racine, compiler le Web avec `flutter build web --no-pub --dart-define=API_BASE_URL=https://localhost:3015`. Depuis `backend`, démarrer la copie Web avec `node --env-file=.env.demo-local scripts/serve-local-demo.js`. Ouvrir `https://localhost:8449` avec un navigateur qui approuve le certificat local. Le profil local de secours démarre avec SMTP et Firebase facultatifs.
5. Utiliser `demo.admin`, `demo.prof.adia`, `demo.prof.il`, `demo.prof.sise`, `demo.etu.adia`, `demo.etu.il` et `demo.etu.sise`, tous au domaine académique fictif configuré par le seed. Le mot de passe initial est lu localement dans `SEED_PASSWORD` et chaque compte le change lors de sa première connexion. Pour la répétition, préparer un compte étudiant d’un autre groupe et vérifier le refus lors de l’ouverture des PDF.

### Téléphone ARM64 sur USB

Préparer un fichier de paramètres Flutter hors de l’index avec `API_BASE_URL=https://127.0.0.1:3015` et `AUTH_DEBUG_CA_BASE64` contenant le certificat **public** local encodé en Base64. Compiler avec `flutter build apk --debug --no-pub --target-platform android-arm64 --split-per-abi --dart-define-from-file=CHEMIN_PRIVE`. La clé TLS reste côté API. Le certificat personnalisé ne s’ajoute au contexte Dart que dans les builds debug.

Sur le poste de soutenance, brancher le téléphone, accepter le débogage USB et vérifier `adb devices -l`, puis `adb -s ID_DU_TELEPHONE shell getprop ro.product.cpu.abi`. Si le retour est `arm64-v8a`, lancer `adb -s ID_DU_TELEPHONE reverse tcp:3015 tcp:3015`, installer l’APK ARM64 produit et confirmer la connexion d’un compte fictif. La connexion est chiffrée et le serveur reste lié à la boucle locale du PC. Si le téléphone ou l’autorisation USB manque, utiliser le navigateur du PC pour la démonstration locale.

## Parcours inter-rôles

| Parcours | Statut | Preuve ou écart |
| --- | --- | --- |
| Admin, comptes et planning | **Partiel** | Création réelle d’un groupe, d’un module et d’une affectation en HTTPS. Création de compte et de séance absentes du routeur admin. La fixture fournit des comptes et créneaux S5. |
| Professeur | **Validé côté API et PostgreSQL** | Consultation des étudiants du groupe, publication de note, enregistrement de l’appel et de l’absence, dépôt et lecture du PDF. Répétition de l’écran sur l’appareil final restante. |
| Étudiant | **Validé côté API et PostgreSQL** | API des notes, absences, créneaux et cours, PDF du bon groupe, création et lecture des attestations. Les fiches des trois filières sont préparées localement. |
| Traitement admin des attestations | **Validé côté API et PostgreSQL** | Dépôt du document PDF sur une demande persistée. |
| Téléchargement étudiant des attestations | **Validé côté API et PostgreSQL** | Octets identiques au document déposé, autre compte refusé. |
| Notifications internes et Firebase métier | **Partiel** | Lecture des annonces présente. Aucune notification créée par la publication de la note, l’appel, le dépôt de cours ou l’attestation dans la recette. La remise Firebase et l’affichage Windows font l’objet d’une preuve séparée. |
| Sécurité | **Validé sur la fixture** | Barrière des trois rôles, refus hors groupe et sans session, fichiers privés, réauthentification et révocation après déconnexion. |
| Persistance après redémarrage | **Validé pour Express et PostgreSQL local** | Arrêt et nouveau processus Express. Groupe, note publiée, appel, absence et PDF restent accessibles. Ancienne session refusée, reconnexion requise. Après arrêt et relance du cluster PostgreSQL, les tables conservent l’affectation, la note, l’appel, l’absence, le cours et l’attestation. |

## Écarts du barème global

Le reste exact de l’estimation précédente est de **14,273 points**. Pour chaque domaine, le manque est `poids × (100 − score) / 100`. Les points mesurent le domaine entier et les lignes indiquent les corrections ou validations qui justifient la prochaine réévaluation.

| Domaine, manque | Nature et gravité | Responsable | Correction et durée active estimée | Soutenance |
| --- | --- | --- | --- | --- |
| Auth, 0,742 | Implanté et à valider sur l’environnement partagé · moyenne | Khadija et Ghizlane | Recetter les trois profils applicatifs Neon et la révocation, 1–2 h après accès. | Démo locale disponible. |
| Étudiant, 1,547 | Implanté et à valider sur appareil · moyenne | Manar | Rejouer les écrans, les liens PDF sur téléphone et les cas de données vides, 1–2 h. | Bloquant pour démonstration sur téléphone seulement. |
| Professeur, 1,536 | Implanté et à valider sur appareil · moyenne | Laila | Répéter appel, notes et PDF depuis les écrans du candidat, 1–2 h. | Bloque la présentation de ces écrans sur l’appareil non testé. |
| Administrateur, 2,952 | Fonctionnalités manquantes · élevée | Ghizlane | Ajouter création de compte temporaire et planification de séance avec autorisation, validation et persistance, 4–8 h. | Bloque ces deux actions en direct. Données préparées disponibles pour la démo. |
| Backend commun, 1,045 | Déclenchement métier absent et clic Windows à valider · élevée | Khadija et propriétaires des opérations | Persister une notification avec la transaction, déclencher Firebase après validation et recetter les erreurs, 3–6 h. | Bloque la preuve d’un push causé par un événement métier. |
| PostgreSQL, 1,020 | Déploiement et droits à valider · moyenne | Ghizlane et Khadija | Contrôler le DDL et les droits du rôle applicatif sur Neon, 1–2 h après accès. | Démo locale disponible. |
| Intégration, 1,911 | Validation finale en équipe · élevée | Équipe | Répéter le scénario à trois rôles, choisir l’ordre de publication et faire approuver le candidat, 2–3 h. | Bloquant pour la livraison définitive. |
| UX/UI, 2,175 | Validation incomplète · moyenne | Manar, Laila et Ghizlane | Vérifier lisibilité, formats et accès clavier sur les appareils retenus, 2–4 h. | Corriger avant la démo tout écran rendu inutilisable. |
| Tests et qualité, 0,775 | Exécution sur matériel réel à valider · moyenne | Khadija et équipe | Installer l’APK ARM64 sur le téléphone, vérifier USB/HTTPS et les trois écrans, 1 h. | Bloque la revendication d’une recette physique complète. |
| Documentation et livraison, 0,570 | Publication à valider · moyenne | Khadija et équipe | Relire le guide, la PR et le scénario, 30–60 min. | Le candidat et le guide locaux permettent la répétition. |

Dans le barème de Khadija, les 17 points restants se répartissent entre Auth sur l’environnement cible (4,50), sécurité commune et droits distants (3,75), EF-38 et déclenchement métier (4,50), intégration d’équipe (2,50), validation et publication (1,75).

## Proposition de Pull Request

**Titre proposé** — Intégrer Auth, Push et l’espace professeur pour la soutenance

**Description proposée** — Assemble les PR nº 14 et nº 16 sur le `main` qui contient la PR nº 17. Réconcilie la session Flutter, les routes Express, la lecture PDF des deux formats stockés et les migrations existantes. Isole les fichiers des tests PDF et fournit un démarrage reproductible sur PostgreSQL local. Les résultats et les actions restant à valider figurent dans ce document.

Présenter une seule PR d’intégration vers `main`, avec les commits de tête des PR nº 14 et nº 16 comme ancêtres. Après accord de l’équipe, choisir la fusion par commit si l’objectif est de préserver cette ascendance et d’éviter de rejouer les deux séries de changements. Si une PR est intégrée séparément entre-temps, actualiser le candidat depuis les nouvelles têtes et refaire les vérifications ciblées avant publication.
