# University Life — Stabilisation avant la soutenance

Base de travail `113024a8bf620a52688d8d0012213b471fb0a794`, branche locale `integration/soutenance-2026-12-08`. Le worktree de stabilisation dérive de ce commit et reprend ses dix résolutions de conflits. La [recette précédente](recette-soutenance.md) contient le démarrage sur PostgreSQL local et les résultats de compilation ARM64.

## Contrats et décisions métier

Périmètre lu dans `Cahier_des_charges_University_Life.pdf` v1.0 du 12 novembre 2026, pages 2 à 8, notamment EF‑02, EF‑13, EF‑17, EF‑35–39, RG‑11/12 et DS‑04. Le complément `Le cahier des charges University Life.docx` précise les créations de comptes internes, les nouvelles notes, les supports et les changements d’horaires. La portée des notifications destinées au professeur doit être précisée avec les propriétaires.

| Périmètre | Code et contrat déjà disponibles | Correctif à coordonner |
| --- | --- | --- |
| Comptes étudiants et professeurs · Ghizlane, Khadija | `lib/features/admin/etudiants/` et `lib/features/admin/professeurs/` affichent des formulaires avec nom, prénom, courriel et mot de passe initial. Le champ métier est le groupe étudiant ou la spécialité professeur. Les clients utilisent `/api/admin/etudiants` et `/api/admin/professeurs`. `admin.routes.js` et `admin.repository.js` assurent les lectures et l’affectation du groupe étudiant. `001` fournit `utilisateur` et les profils, `002` le drapeau temporaire et Auth le hash Argon2id et le changement à la première connexion. | Ghizlane confirme les opérations POST/PUT/DELETE de ses écrans, le mode de remise du mot de passe et la politique de retrait des comptes liés à des données. Ajouter les écritures admin sous la session du rôle admin. Créer `utilisateur` et le profil dans une transaction, déduire le rôle du flux, valider unicité et domaine, initialiser le drapeau temporaire. Tester la création concurrente et le refus sans droits. Le PDF autorise la démo actuelle avec des comptes préchargés. |
| Séances et planning · Ghizlane, Manar, Laila | `lib/features/admin/seances/` cible `/api/admin/seances` pour les séances datées. `lib/features/admin/emplois_du_temps/` cible `/api/admin/emplois-du-temps` pour les créneaux de semaine. Les clients envoient `assignmentId`, lieu et heures, ainsi que la date ou le jour. Les écrans peuvent aussi envoyer `teacherId` et `groupId`. Les routeurs Express admin ne montent pas ces opérations. `001` fournit `affectation`, `seance` et `emploi_du_temps`. `007` ajoute l’horodatage d’appel. | Décider si la planification génère une séance depuis le créneau hebdomadaire ou si les deux objets s’éditent séparément. Déduire professeur, module et groupe de l’affectation, ou refuser une incohérence avec les valeurs du formulaire. Valider créneau, groupe, professeur et salle. Spécifier le traitement d’une séance dont l’appel a déjà été enregistré. Vérifier la lecture des deux rôles depuis leurs dépôts existants. |
| Annonces admin · Ghizlane | `AdminNotificationService` envoie déjà `title`, `message` et `groupId` à `/api/admin/notifications`, avec `groupId` nul prévu pour les étudiants. Route Express absente. `001` et `006` décrivent les audiences et la lecture par destinataire. | Autoriser le rôle admin, confirmer le contrat de lecture et faire expliciter la diffusion à tous dans le formulaire. Choisir avec Ghizlane comment reconnaître le rejeu d’une publication volontaire. |
| Nouveau support PDF · Laila, Manar | `POST /api/teacher/courses`, `teacher.controller.js`, `teacher.service.js` et `teacher.repository.js` vérifient affectation et PDF. `student.repository.js` expose les cours de l’affectation du groupe connecté. | Insérer une notification dans la même transaction que le nouveau cours. Déduire le groupe de la ligne d’affectation autorisée. Confirmer avec Laila la règle de rejeu du dépôt et garder la suppression du fichier orphelin en cas d’échec SQL. |
| Notes publiées · Laila, Manar | `POST /api/teacher/modules/:moduleId/grades/publish` publie les brouillons éligibles. Le dépôt étudiant lit uniquement les notes publiées de son compte. | Utiliser les étudiants des lignes qui passent de brouillon à publié. Confirmer si une correction puis une republication doit alerter de nouveau. Garder la saisie brouillon sans notification. Le push reste générique et la note se consulte après authentification. |
| Changement d’horaire · Ghizlane, Manar, Laila | Les deux lecteurs de planning existent. Le changement déclencheur dépend du contrat d’écriture du planning. | Confirmer les mutations qui justifient une alerte et les audiences étudiant et professeur. Déduire ces audiences de l’affectation modifiée. |
| Attestation acceptée · Ghizlane, Manar | DS‑04 spécifie l’alerte entre décision et téléchargement. `admin-attestations.routes.js` et `admin-attestations.repository.js` fournissent la preuve d’acceptation par dépôt de PDF. `student.routes.js` et `student.repository.js` filtrent la demande et le PDF du compte connecté. | Utiliser la première transition `pending → accepted` et déduire le destinataire du profil étudiant de la demande mise à jour. Décider séparément si un refus ou une simple demande doivent notifier et qui reçoit cette éventuelle alerte. |

Les accords des propriétaires sont en attente. Préparer les changements métier dans des branches distinctes depuis le candidat, une fois l’accord donné. Noms proposés `integration/admin-comptes-seances`, `integration/professeur-evenements` et `integration/admin-notifications`. Le corps exact des modifications, les compatibilités et les tests ci-dessus constituent le support de coordination.

Le transport constitue un écart distinct dans l’administration. Les services qui utilisent `lib/features/admin/services/admin_api.dart` construisent encore leur Dio avec `http://127.0.0.1:3000`, des chemins relatifs sans préfixe `/api` et aucun transport de session. L’écran Séances affiche l’erreur de chargement dans Chrome. Avec Ghizlane, raccorder ces services au `SessionHttpClient` qui sert déjà les attestations admin, avant la recette des nouvelles routes et des écrans de référentiel dont les routes Express existent.

EF‑39 reste partiel. Le professeur dispose d’une action de lecture persistée dans `notification_lecture`. La page et la route étudiantes affichent la boîte de réception, et le changement d’état lu/non lu étudiant reste à raccorder avec Manar.

## Service commun de notification

`backend/src/modules/push/business-notifications.js` est disponible dans Express via `app.locals.businessNotifications`. Le rappel métier reçoit le client SQL transactionnel et renvoie `{ value, notification }`. Il fournit `notification` uniquement si l’opération a effectivement produit une nouvelle transition. L’audience est explicite et prend l’une des formes `{ userIds: [...] }`, `{ groupId }` ou `{ allStudents: true }`. Elle provient des données autorisées par le module métier.

La notification interne est insérée dans la même transaction que l’écriture métier. Les destinataires d’un groupe sont ses profils étudiants. Les identifiants individuels dupliqués sont éliminés avant insertion. Express tente le push générique après le commit. Une erreur fournisseur est résumée dans `pushFailures` et l’écriture déjà enregistrée reste valide. Aucune route métier ni migration n’a été ajoutée.

Le rejeu d’une opération concurrente doit être déterminé par une transition atomique du module, par exemple un `UPDATE ... WHERE statut = 'pending' RETURNING ...` pour l’attestation. Le schéma officiel n’enregistre pas le succès de livraison Firebase. Une file durable, une reprise après arrêt du processus ou l’idempotence d’un dépôt répété exigent un contrat distinct approuvé.

**Validation technique** — Node **149/149**, dont six nouveaux tests du service commun. Sur PostgreSQL local isolé, deux transactions concurrentes sur la même décision produisent une seule notification interne et un seul appel simulé. Une lecture depuis une deuxième connexion confirme que le commit précède l’appel fournisseur. Le groupe ADIA ne notifie pas IL, la diffusion explicite cible les trois étudiants et le refus d’une cible inexistante annule la transaction. Le fournisseur simulé indisponible laisse la décision enregistrée. Le démarrage HTTPS du nouveau serveur retourne `200` sur `/health` et `401` sur la lecture étudiante sans session.

## Part de Khadija réalisable en local

| Reste du barème | Travail indépendant et dépendance |
| --- | --- |
| Auth sur l’environnement cible · 4,50 points | Recette des espaces sur une copie locale des comptes existants. Les droits, profils et connexions de production restent à recetter avec le rôle applicatif Neon. |
| Sécurité commune et droits distants · 3,75 points | Vérifier l’isolation des fichiers et des lectures depuis Flutter Web, garder les écritures et le déclenchement après commit dans le même contrat d’intégration. Le contrôle des droits effectifs sur Neon reste à faire. |
| Push · 4,50 points | Service commun transactionnel vérifié localement. Le raccordement aux cinq opérations dépend des accords. Chrome sous Windows bloque encore l’observation du clic. |
| Intégration d’équipe · 2,50 points | Rejouer le scénario inter-rôles, préparer la PR et l’ordre de coordination. La revue des propriétaires reste nécessaire. |
| Validation et publication · 1,75 point | Préparer la procédure de retour arrière et les commandes de recette physique. La publication et le téléphone restent à confirmer. |

## Scénario de démonstration

Utiliser le jeu de sept comptes fictifs préparé dans le [guide de démarrage](recette-soutenance.md#démarrage-depuis-un-clone-propre). ADIA donne le parcours cours, notes et absence. IL sert de contrôle d’isolation et possède une demande préexistante. SISE fournit la troisième filière et son propre créneau. Pour une répétition qui modifie les mots de passe ou les demandes, utiliser une copie de la fixture.

1. Ouvrir le site en HTTPS, se connecter en étudiant ADIA et effectuer le changement de mot de passe initial si nécessaire. Montrer tableau de bord, notes, absences, la vue Semaine puis vendredi et l’annonce interne. Envoyer une demande de scolarité.
2. Se déconnecter. Dans l’espace professeur ADIA, ouvrir un module affecté et déposer le PDF d’exemple sous un titre reconnaissable. Déposer un document de démonstration dépourvu de données personnelles.
3. Dans l’espace administrateur, ouvrir la liste des demandes, identifier celle de l’étudiant ADIA, accepter la demande en déposant un PDF, puis contrôler sa présence dans la liste.
4. Revenir au compte ADIA, ouvrir les cours puis télécharger l’attestation depuis « Mes attestations ». Ouvrir ensuite IL et vérifier que le cours et la demande d’ADIA restent privés. Le vendredi, comparer B204, A12 et A15 pour ADIA, IL et SISE.
5. Pour la partie notification, montrer l’annonce interne préparée et distinguer la preuve historique de réception Firebase du raccordement métier restant. Les créations admin de comptes et de séances sont des écarts identifiés, les comptes et créneaux préchargés rendent le scénario reproductible.

### Résultats observés dans Flutter Web

Flutter Web compilé depuis le candidat, analyse sans problème, **124/124 tests widgets**. La recette a piloté les contrôles visibles dans Chrome headless, sur une copie HTTPS distincte des sept comptes et des trois créneaux. Les mots de passe de la base de démonstration d’origine ont été préservés. Les captures et journaux de recette résident dans le dossier de preuves ignoré.

| Parcours | Résultat observé |
| --- | --- |
| Auth et espaces | Connexion des trois rôles, changement de mot de passe temporaire, déconnexion dans le menu Compte et connexion d’un autre compte dans le même navigateur. |
| Étudiant ADIA | Tableau de bord personnalisé, B204 le vendredi, note publiée, absence et annonce interne affichées. |
| Cours professeur vers étudiant | Dépôt réel d’un PDF depuis le module professeur ADIA. Le clic depuis le catalogue ADIA récupère les octets du PDF d’origine. Le support reste absent du catalogue IL. |
| Attestation | ADIA envoie le formulaire, l’admin dépose le PDF sur la demande et ADIA le récupère depuis « Mes attestations ». IL voit sa propre demande et ne voit pas celle d’ADIA. |
| IL et SISE | A12 et A15 visibles dans les espaces étudiants correspondants. |
| Planning admin | L’écran Séances s’ouvre et affiche son erreur de chargement. Il utilise l’ancien client admin. Les lectures du planning depuis les espaces étudiant et professeur sont disponibles. |
| Notifications | Annonce interne visible depuis le tableau de bord puis la liste étudiante. Les déclencheurs métier des propriétaires restent à raccorder et le changement d’état lu/non lu étudiant reste ouvert. |

### APK ARM64

Après avoir branché le téléphone et autorisé le débogage USB, lancer les commandes depuis la racine du dossier `university_life` du poste qui exécute l’API HTTPS sur `127.0.0.1:3015`. L’APK debug préparé utilise cette adresse et embarque uniquement le certificat public de recette.

```powershell
$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
& $adb devices -l
$telephone = 'IDENTIFIANT_AFFICHE_PAR_ADB'
& $adb -s $telephone shell getprop ro.product.cpu.abi
& $adb -s $telephone reverse tcp:3015 tcp:3015
& $adb -s $telephone reverse --list
$apk = (Resolve-Path '.\auth-completion\build\integration-2026-12-08-pr17\build\app\outputs\flutter-apk\app-arm64-v8a-debug.apk').Path
& $adb -s $telephone install -r $apk
& $adb -s $telephone shell am start -n com.example.university_life/.MainActivity
# Après la recette téléphonique
& $adb -s $telephone reverse --remove tcp:3015
```

Contrôler `arm64-v8a`, l’état `device`, puis une connexion avec un compte fictif sur l’APK. Le commit préparé ne nécessite pas de changement des certificats système du téléphone.

## PR d’intégration proposée

**Titre** — Intégrer University Life pour la soutenance et préparer les notifications transactionnelles

**Description** — Le candidat reprend `main` à `68e14d3` avec la PR étudiante nº 17 et les têtes des PR nº 14 et nº 16. Il conserve le transport Auth, les PDF privés, le planning et les attestations raccordés, la fixture PostgreSQL locale, les scripts de lancement et le correctif d’isolation des tests PDF. Le service commun prépare l’enregistrement transactionnel des notifications et la tentative Firebase après commit. Les déclencheurs métier restent soumis à l’accord des propriétaires.

**Conflits résolus dans le candidat de référence** — `.gitignore`, assemblage Express dans `backend/src/app.js`, injection des clients dans `lib/app.dart`, test Auth professeur dans `test/features/auth/auth_integration_test.dart`. La PR nº 17 a ensuite demandé six résolutions sur `backend/migrations/README.md`, `backend/src/app.js`, `backend/src/middleware/course-upload.js`, `backend/src/server.js`, `lib/features/auth/models/auth_session.dart` et `lib/features/auth/services/http_auth_service.dart`. Ces dix résolutions existent dans le commit de base. Le raccord PDF étudiant autorisé conserve les noms simples et les chemins anciens.

**Démarrage** — Suivre le [guide depuis un clone propre](recette-soutenance.md#démarrage-depuis-un-clone-propre). Les profils, les certificats, les preuves brutes et les binaires vivent hors de l’index.

**Retour arrière** — Avant fusion, continuer la répétition sur `113024a8bf620a52688d8d0012213b471fb0a794` avec un worktree de repli. Après une éventuelle fusion par commit et accord de l’équipe, préparer sur une branche de rétablissement `git revert -m 1 <SHA_DU_COMMIT_DE_FUSION_DANS_MAIN>`, vérifier la PR de rétablissement, puis redémarrer Express et republier le build Web correspondant. Les migrations officielles et les données partagées restent en place. Le redémarrage d’Express demande une nouvelle connexion. Rejouer le démarrage des trois rôles et les PDF privés avant le déploiement du retour arrière.

**Limites et décisions** — Les approbations métier, les paramètres Windows de Chrome, le rôle applicatif Neon et le téléphone restent des dépendances distinctes. Les preuves réelles de réception Firebase et de réinitialisation SMTP du matin sont conservées. L’audit Windows de cette reprise s’est limité à une lecture WinRT, qui rapporte encore `DisabledForApplication`.
