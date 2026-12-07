# University Life — Intégration des contributions

## Reprise sur la PR 13

`origin/main` à `9a947ec` ajoute les migrations `002–006` et le seed S5. Aucun nouveau commit métier publié n’a changé les branches étudiant API, professeur et admin depuis les références déjà intégrées. La recette locale officielle confirme la compatibilité du rôle applicatif et les référentiels de trois filières, neuf modules, six affectations et trois séances. En HTTPS, les trois comptes temporaires fictifs se connectent et sont bloqués avant changement. Les deux routes métier protégées testées, modules professeur et filières admin, répondent après changement. Le scénario ci-dessous conserve les preuves précédentes et leurs limites.

Une seconde base locale sur `001–006` a servi à rejouer les écritures via HTTPS. L’affectation admin répond `201`. La note publiée et l’absence sont présentes dans PostgreSQL. Le dépôt PDF répond `201`, le fichier de recette est identique à l’original et le catalogue professeur le retourne. La liste de séances du professeur répond `200`. La demande étudiante répond `201` sans ajouter de ligne à `demande_attestation`. La lecture par l’étudiant des écritures de son groupe et le traitement d’attestation côté admin restent ouverts.

La migration `006` fournit le ciblage individuel et `notification_lecture`. L’accord restant concerne le contrat API, la vérification de propriété et le moment de l’envoi après persistance. Les responsables conservent leurs modules. Estimations à valider avec eux.

| Responsable | Fichiers et résultat attendu | Estimation de raccordement |
| --- | --- | --- |
| Manar | `backend/src/modules/student/student.routes.js` et services `lib/features/student`. Remplacer les réponses statiques par le profil et le groupe authentifiés. Relire notes publiées, absences, PDF et attestations avec deux groupes et deux comptes. | 4–8 h, après contrat PDF et attestations. |
| Laila | `lib/features/teacher/services/teacher_api_helper.dart` et `backend/src/modules/teacher/teacher.repository.js`. Client commun, filtrage module et groupe, PDF privé et tests avec deux affectations. | 3–6 h. |
| Ghizlane | `backend/src/modules/admin/admin.routes.js`, `lib/features/admin/services/admin_api.dart` et migrations du périmètre. Création des comptes temporaires, planning, traitement des attestations et contrôle des droits Neon. | 4–8 h selon la couverture admin. |
| Khadija | `backend/src/app.js` et `lib/core/network/session_http_client.dart`. Programmer le retrait du montage statique après validation des routes privées. Recetter les trois rôles, la non-divulgation des fichiers et la notification persistée avant push. | 3–5 h après disponibilité des routes. |

La base compare le code partagé `origin/main` à `ed9f29e` et les changements locaux de `fix/auth-completion`. Les branches étudiant, professeur et administrateur examinées sont déjà ancêtres de `main`. L’intégration a été assemblée dans une copie de test, avec `001_schema.sql`, le seed du dépôt et la [migration candidate](examples/ef05-ef06-ef38-candidate.sql). Le worktree `integration-local` reste détaché à `ed9f29e` avec ses huit fichiers locaux.

## Procédure d’intégration du 8 décembre

1. Travailler dans une copie de recette propre. Relever les quatre contributions GitHub, leurs PR, leurs SHA et leur base. Exécuter `git fetch origin`, `git branch -r -v` et `git log --oneline --decorate -12 origin/main`. Associer chaque branche aux changements et au propriétaire avant de demander une fusion.
2. Pour chaque ref publiée, comparer `git rev-list --left-right --count "origin/main...$ref"`, `git diff --name-status "origin/main...$ref"` et `git merge-tree --write-tree origin/main $ref` dans la copie. Noter le fichier, le propriétaire et la décision de résolution. Après validation d’un ordre, refaire la comparaison sur chaque nouvelle base candidate. Laisser les worktrees personnels en place.
3. Appliquer `001–006` et les nouvelles migrations à un cluster PostgreSQL local de recette. Utiliser le script S5 local avec des comptes fictifs et le rôle limité. Vérifier clés, permissions, notes et présences uniques et opérations idempotentes. Relever le schéma Neon en lecture seule et faire approuver toute action sur la base commune. [Relevé Neon](postgresql-neon.md)
4. Comparer les contrats avec les trois espaces. Pour chaque route, relever méthode, chemin, corps, réponses, rôle et règle de propriété. Contrôler `SessionHttpClient`, Cookie/Bearer, protections d’écriture, mêmes DTO et comportement `401/403`. Identifier les clients Dio et URLs métier encore dupliqués.
5. Jouer les lignes de la matrice sur deux groupes et avec les trois rôles fictifs. Vérifier les écritures en SQL via un opérateur de recette distinct. Pour les accès sensibles, vérifier le rejet dans les scénarios de l’équipe sans manipuler de dossiers réels. Rattacher les captures et sorties à un SHA, au schéma, au rôle et à la plateforme. Étiqueter séparément preuves unitaires, SQL réel, navigateur et appareil.
6. Rejouer le verrouillage des paquets avec `npm ci` et `flutter pub get --enforce-lockfile`. Lancer `npm test`, les deux suites PostgreSQL locales, `npm audit`, `flutter analyze` et `flutter test`. Compiler Android et Web, vérifier le certificat HTTPS, contrôler l’activation du worker et recetter le binaire avec un compte fictif.
7. Pour tout écart, relever l’exigence, la preuve et le propriétaire. Tester d’abord la correction ciblée, puis la suite complète. Conserver la version locale stable tant que l’isolation des PDF, du module étudiant ou des notes n’est pas démontrée. Préparer les PR et le récapitulatif de livraison après accord.

## Matrice de recette EF et ENF

Les preuves décrivent `origin/main` à `9a947ec` et la contribution Auth/Push locale. **V** signale un critère vérifié dans le périmètre indiqué, **P** une chaîne partielle et **B** une dépendance externe. Les validations du 8 décembre doivent enregistrer le SHA testé et le résultat observé.

| Exigence | Responsable | Preuve actuelle | Contrôle d’acceptation du 8 décembre |
| --- | --- | --- | --- |
| EF‑01 Connexion académique | Khadija | V · HTTPS et Argon2id sur trois rôles fictifs | Admettre le domaine configuré, refuser les autres et les données invalides. |
| EF‑02 Comptes préchargés | Ghizlane, Khadija | P · Six comptes académiques agrégés sur Neon, S5 local | Préparer des comptes fictifs distincts, inclure les trois rôles et la création admin autorisée. |
| EF‑03 Absence d’inscription publique | Khadija | V · API et routes UI inventoriées | Rechercher un endpoint ou écran public d’inscription. |
| EF‑04 Trois rôles | Khadija | V · Sessions et bases locales | Vérifier la provenance du rôle serveur et l’accès strict à chaque espace. |
| EF‑05 Mot de passe temporaire | Khadija, Ghizlane | V en local · `002` présent sur Neon | Vérifier les trois rôles, le `403` avant changement et la révocation des anciennes sessions. |
| EF‑06 Réinitialisation | Khadija | B pour le relais réel · `003` déployé, usage unique en SQL | Envoyer un lien vers une boîte fictive autorisée, neutralité, expiration et révocation. |
| EF‑07 Déconnexion | Khadija | V · Express, Flutter et cookie Web | Confirmer effacement local et `401` de la session, y compris après erreur réseau. |
| EF‑08 Redirection par rôle | Khadija | V · Tests de navigation et HTTPS | Tester login, restauration et lien direct sur Android et Web. |
| EF‑09 Filières | Ghizlane | P · API et S5 local, jeu partagé incomplet | CRUD via écran et contrôle des relations, confirmer ADIA/IL/SISE. |
| EF‑10 Groupes | Ghizlane | P · Référentiel SQL | Vérifier filtre filière, compte S5 et affectation groupe. |
| EF‑11 Modules S5 | Ghizlane | P · Neuf modules dans le seed de recette | Démontrer CRUD et disponibilité dans les espaces consommateurs. |
| EF‑12 Affectations | Ghizlane | P · Affectation API `201` persistée | Rejouer le formulaire avec professeur, module et groupe et vérifier son effet. |
| EF‑13 Séances | Ghizlane | P · Lecture professeur, édition admin attendue | Créer, modifier et supprimer une séance et détecter les conflits. |
| EF‑14 Consulter les demandes admin | Ghizlane | P · Table et projet d’écran | Filtrer et lire uniquement les demandes autorisées. |
| EF‑15 Décider d’une demande | Ghizlane | P · Statuts SQL, parcours incomplet | Accepter ou refuser une demande persistée, conserver le motif prévu. |
| EF‑16 Déposer le PDF d’attestation | Ghizlane | B · Route privée à fournir | Limiter aux demandes acceptées, valider PDF et propriété. |
| EF‑17 Publier des notifications | Ghizlane | P · Ciblage en `006` | Publier pour un groupe ou un individu, vérifier le destinataire. |
| EF‑18 Modules et groupes professeur | Laila | P · Réponse SQL et HTTPS, raccord Flutter à vérifier | Lire seulement les affectations du professeur avec le client commun. |
| EF‑19 Planning professeur | Laila | P · Séances lues via l’API | Vérifier vue jour/semaine et accès à deux affectations distinctes. |
| EF‑20 Déposer des supports PDF | Laila | P · Multipart `201` et preuve du fichier, accès privé restant | Tester dépôt, catalogue, taille et lecture réservée. |
| EF‑21 Consulter les supports professeur | Laila | P · Catalogue SQL | Comparer liste, lecture et édition au périmètre d’affectation. |
| EF‑22 Saisir une note finale | Laila | P · Note publiée en SQL, règle finale à figer | Saisir 0 à 20 et tester l’unicité par étudiant et affectation. |
| EF‑23 Modifier les notes | Laila | P · Écriture SQL, filtrage de lecture à vérifier | Modifier sur affectation valide, vérifier publication et refus hors groupe. |
| EF‑24 Présences | Laila | P · API et persistance locales | Enregistrer l’absence et contrôler l’unicité séance/étudiant. |
| EF‑25 Corriger les absences | Laila | P · API locale, parcours écran incomplet | Corriger une absence existante, relire et vérifier les droits. |
| EF‑26 Tableau de bord étudiant | Manar | P · Interface et données de démonstration | Comparer les compteurs à la base du profil courant. |
| EF‑27 Planning quotidien | Manar | P · Route et écran partiels | Montrer seulement les séances du jour du groupe authentifié. |
| EF‑28 Planning hebdomadaire | Manar | P · Vue avec données de démonstration | Montrer la semaine du groupe avec le bon fuseau. |
| EF‑29 Consulter les supports étudiant | Manar, Laila | P · PDF disponible côté professeur | Afficher le document du groupe et vérifier le refus hors groupe. |
| EF‑30 Consulter les notes | Manar, Laila | P · Note publiée en SQL, client étudiant partiel | Comparer l’écran aux notes publiées de l’étudiant seulement. |
| EF‑31 Consulter les absences | Manar, Laila | P · Absence persistée côté professeur | Relire seulement les enregistrements du compte étudiant. |
| EF‑32 Demander une attestation | Manar | P · HTTP `201` sans persistance | Créer la demande authentifiée et la retrouver après redémarrage. |
| EF‑33 Suivre une demande | Manar, Ghizlane | P · Statuts disponibles, chaîne partielle | Suivre la transition admin pour le seul demandeur. |
| EF‑34 Télécharger une attestation | Manar, Ghizlane | B · Gestion du PDF privé à livrer | Ouvrir un PDF accepté, refuser les autres titulaires. |
| EF‑35 Consulter les annonces | Manar | P · Tables présentes, lecture métier partielle | Contrôler diffusion générale, groupe et cas individuel. |
| EF‑36 Stocker les notifications | Ghizlane | P · Tables `notification` et `notification_lecture` sur Neon | Persister via le contrat métier et vérifier le ciblage. |
| EF‑37 Afficher les notifications | Manar, Laila | P · Écrans et données partielles | Afficher la notification interne après publication sur deux rôles concernés. |
| EF‑38 Push Firebase | Khadija, équipe | P · SDK réel, Chrome reçoit et le worker affiche, clic système et émission métier ouverts | Tester clic réel, Android, Web, désactivation et émission après validation de l’écriture métier. |
| EF‑39 Lu/non lu | Manar, Ghizlane | P · Clé de lecture individuelle présente | Marquer pour un seul compte et vérifier persistance et isolation. |
| ENF‑01 Flutter/Dart | Khadija | V · Verrou et 83 tests Flutter | Rejouer les tests et les builds avec la version d’équipe. |
| ENF‑02 Node/Express | Khadija | V · Pile et suites Node | Démarrer une copie propre et vérifier HTTPS et erreurs. |
| ENF‑03 PostgreSQL | Ghizlane | P · Local validé et Neon audité, jeu S5 partagé incomplet | Recetter avec le rôle applicatif dédié et migrations vérifiées. |
| ENF‑04 REST/JSON/HTTPS | Khadija | P · TLS local et distant, URL de livraison à confirmer | Vérifier certificat, origines, HTTP direct refusé pour Auth et format des réponses. |
| ENF‑05 Hash sécurisé | Khadija, Ghizlane | V · Argon2id et fixtures | Valider toute création admin et vérifier que l’API ne divulgue aucun hash. |
| ENF‑06 Contrôle des rôles | Khadija, équipe | P · Contrôles communs validés, étudiant à raccorder | Tester rôle autorisé, `401`, `403` et session temporaire sur chaque espace. |
| ENF‑07 Isolation des données | Équipe | P · Push validé en fixture et PDF/métier ouverts | Test négatif de propriété, groupe et accès direct aux fichiers. |
| ENF‑08 Cohérence mobile | Équipe | P · Thème commun, recette des écrans à poursuivre | Tester petit écran, clavier, texte et navigation par rôle. |
| ENF‑09 Formulaires et PDF | Équipe | P · PDF professeur déposé, téléchargement privé à raccorder | Tester formats, taille, erreurs métier et accès PDF authentifié. |
| ENF‑10 Gestion des erreurs | Khadija, équipe | P · Erreurs Auth et réseau testées | Réponse contractuelle sur `400/401/403/503` et retour UI dans chaque espace. |
| ENF‑11 GitHub | Équipe | P · Historique des PR et série locale préparée | Revoir chaque PR, préserver la traçabilité et associer la CI au SHA. |
| ENF‑12 Installation et documentation | Équipe | V en recette · Guides et repli local disponibles | Repartir d’un clone et suivre le guide de démonstration. |

### Règles de gestion et réception finale

| Règle | Vérification |
| --- | --- |
| RG‑01 | Email unique, format académique, normalisation et unique rôle. |
| RG‑02 | Étudiant, groupe et filière alignés sur S5. |
| RG‑03 | Plusieurs affectations possibles et unicité du triplet. |
| RG‑04 | Salle et ordre des heures valides, absence de conflits. |
| RG‑05 | Une note finale de 0 à 20 par étudiant et affectation. |
| RG‑06 | Une présence par étudiant et séance. |
| RG‑07 | Professeur limité aux groupes et modules affectés. |
| RG‑08 | Planning modifiable uniquement par l’admin. |
| RG‑09 | Transitions d’attestation autorisées et contrôlées. |
| RG‑10 | PDF d’attestation servi seulement à son destinataire. |
| RG‑11 | Ciblage individuel, groupe ou global et lecture isolée. |
| RG‑12 | Aucun accès à une inscription publique. |

| Critère | Couverture à rejouer |
| --- | --- |
| CA‑01 | Connexion, mot de passe temporaire et espace correct, EF‑01/05/08. |
| CA‑02 | Organisation et modification des séances, EF‑13/19/27/28. |
| CA‑03 | Support visible du seul groupe, EF‑20/21/29. |
| CA‑04 | Note modifiable et visible après publication, EF‑22/23/30. |
| CA‑05 | Présences et absence de doublon, EF‑24/25/31. |
| CA‑06 | Tableau de bord et planning jour/semaine, EF‑26–28/30/31. |
| CA‑07 | Attestation, décision et PDF privé, EF‑14–16/32–34. |
| CA‑08 | Notifications, lecture et push, EF‑17/35–39. |
| CA‑09 | Auth, isolation et refus des accès non autorisés, ENF‑06/07. |
| CA‑10 | Erreurs gérées et installation, ENF‑10/12 et builds des deux cibles. |

Demandes complémentaires à arbitrer avec les propriétaires · création des comptes admin et gestion des semestres, liste des étudiants du professeur, édition des supports et motifs de refus. Valider leurs contrats et leurs tests avec les fiches par membre avant d’ajouter des exigences à la livraison.

## Préconditions et preuves

Le cluster jetable écoutait sur `127.0.0.1:55508`. La base `ul_mission_integration` contient six comptes fictifs et les données de référence du seed. Les trois comptes de rôle utilisés ont reçu des mots de passe temporaires générés pour l’essai. Le backend montait les vrais routeurs, les dépôts PostgreSQL et Auth sur HTTPS avec validation du certificat local. Les tests Auth et push qui modifient les fixtures ont utilisé une autre base du même cluster, `university_life_auth_test`.

| Scénario | Comptes et routes observées | Résultat attendu et constaté | Statut et responsable |
| --- | --- | --- | --- |
| A · Compte et Auth | Un compte fictif par rôle. `login`, `me`, `change-password`, `logout` et route push protégée | Pour chaque rôle, login et restauration 200 avec le drapeau, barrière 403, changement 204, ancienne session 401, reconnexion 200 avec le bon rôle, logout 204 puis 401. | Auth validée sur schéma candidat. Création administrative absente du routeur. Ghizlane pour cette étape et le déploiement SQL. |
| B · Notes | Admin, professeur, groupe du seed et étudiant de ce groupe. `POST /api/admin/affectations`, `POST /api/teacher/modules/:id/grades` et `/publish` | Affectation 201, saisie et publication 200. PostgreSQL contient la note fictive publiée. La route étudiante utilise une réponse fixe. | Partiel. Laila pour l’isolation par groupe, Manar pour la lecture étudiante. |
| C · Absences | Professeur affecté, séance de son groupe et étudiant fictif. `GET/POST /api/teacher/sessions/:id/attendance` | Écriture et lecture professeur 200, une ligne SQL pour l’étudiant et la séance. La lecture étudiante n’est pas reliée à cette ligne. | Partiel. Manar pour la lecture et son isolation. |
| D · PDF | Professeur affecté, PDF d’exemple du dépôt. `POST /api/teacher/courses` et `GET /api/teacher/modules/:id/courses` | Dépôt 201, catalogue 200, taille du fichier identique et métadonnée en SQL. La liste étudiante est fixe et `/uploads` est monté en statique. | Partiel. Laila et Manar pour les routes privées, Khadija pour le retrait du montage après réception des remplaçants. |
| E · Emploi du temps | Professeur affecté. `GET /api/teacher/modules/:id/sessions` | Une séance du seed retournée. Création admin absente, planning étudiant fixe. | Partiel. Ghizlane, Laila et Manar pour la chaîne de planification. |
| F · Attestation | Étudiant fictif. `POST /api/student/attestations` | 201 en mémoire, sans nouvelle ligne dans `demande_attestation`. Route de traitement admin et PDF absents. | Partiel. Manar et Ghizlane. |
| G · Sécurité | Professeur sans session, étudiant/professeur/admin avec session révoquée et professeur sur route admin ou paramètre invalide | 401 sans session ou après révocation, 403 mauvais rôle, 400 identifiant invalide. Les limites étudiantes, les PDF et le filtre de notes restent ouverts à la revue des propriétaires. | Contrôles communs vérifiés sur routes protégées. Isolation globale partielle. |
| H · Persistance | Note, absence et PDF créés en B–D. Deux processus Express successifs avec la même base | Une note, une absence et un support toujours en SQL. `me` 401 avec l’ancien jeton. Nouvelle connexion 200 et mêmes affectations professeur. | Persistance des écritures testées validée. L’attestation mémoire est hors de ce résultat. |
| I · Notifications | Lecture de `app.locals.pushSender`, routeurs et table `notification` | Le service d’envoi existe. Les routeurs métier ne l’appellent après aucune persistance et le suivi individuel lu/non lu manque. | Bloqué pour le parcours métier. Voir les [résultats Auth et Push](finalisation-auth.md). |

## Corrections à soumettre aux propriétaires

- **Ghizlane** · Faire passer `lib/features/admin/services/admin_api.dart` du client HTTP local au transport commun et raccorder les chemins réels `/api/admin`. Livrer la création de compte avec le hash Argon2id et le drapeau temporaire, le planning, le traitement des attestations et les migrations. Vérifier les liens filière, groupe, module et semestre et les conflits de planning.

### Manar · API et espace étudiant

1. Dans `backend/src/modules/student/student.routes.js`, monter le traitement commun des cookies et Bearer, la protection CSRF des écritures et `authenticate` suivi de `authorize('etudiant')`. Résoudre `etudiant` depuis `req.auth.user.id_utilisateur` et prendre le groupe dans le profil en base. Valider le périmètre de toutes les ressources reçues comme paramètres.
2. Remplacer les réponses de démonstration existantes. Pour `GET /api/student/courses`, joindre `cours` à `affectation` et filtrer sur le groupe. Pour `/grades`, filtrer par `id_etudiant` et `publiee = TRUE`. Pour `/absences`, lire les lignes du profil avec la séance et son module. Pour `/timetable`, joindre `emploi_du_temps` et son affectation, et appliquer le filtre de groupe. Pour `GET/POST /api/student/attestations`, lire et créer dans `demande_attestation` avec `id_etudiant` côté serveur, les types SQL connus et un statut initial `pending`. Aligner avec Ghizlane le traitement admin et le contrat de téléchargement des attestations acceptées.
3. Dans `lib/features/student/{courses,grades,absences,timetable,attestations}/services/`, injecter `SessionHttpClient` dans `StudentCoursesService`, `GradesService`, `AbsencesService`, `TimetableService` et `StudentAttestationsService`. Câbler les providers de l’espace au client commun. Remplacer les clients Dio locaux et leurs adresses par défaut. Aligner les DTO sur les routes conservées et appeler `downloadPdf` sur l’identifiant autorisé après validation du contrat PDF avec Laila. Respecter l’invalidation commune pour `401` et les refus métier `403`.
4. Livrer un test avec deux étudiants, deux groupes et deux professeurs, une note publiée et un brouillon, une absence, un support et un créneau de planning par groupe. Démontrer l’isolation y compris sur accès direct à un PDF et la conservation d’une demande après redémarrage. Vérifier `401` sans session, `403` avec un autre rôle ou un mot de passe temporaire, et tester le transport Cookie Web et Bearer Android.

### Laila · Transport et isolation de l’espace professeur

1. Dans `lib/features/teacher/services/teacher_api_helper.dart` et `lib/features/teacher/teacher_providers.dart`, passer le `SessionHttpClient` fourni par l’application aux services modules, étudiants, notes, présences et cours. Conserver les chemins et DTO de `/api/teacher`. Pour `POST /api/teacher/courses`, utiliser `SessionHttpClient.post` avec un `FormData` contenant `file`, `assignmentId` et `title`. Utiliser `downloadPdf` sur la route privée convenue.
2. Dans `backend/src/modules/teacher/teacher.repository.js`, corriger `getGrades`. Joindre `etudiant` par `note.id_etudiant` et limiter `EXISTS` à l’affectation du professeur sur le même module **et le même groupe que l’étudiant**. Tester la cohérence de `saveGrades` et `publishGrades` avec ce périmètre. Sur les présences, contrôler l’affectation de la séance et l’appartenance de chaque étudiant au groupe. Sur les supports, vérifier l’affectation à la création, à la liste, à la suppression et au téléchargement.
3. Se coordonner avec Manar sur l’identifiant stable du PDF, les routes privées et les DTO. Tester deux professeurs affectés au même module sur deux groupes distincts, puis vérifier lecture, tentative d’écriture, publication, appel d’une séance étrangère, dépôt et lecture PDF. Joindre un essai Web par cookies et Android par Bearer.

### Notification interne et Push

Ghizlane valide le contrat de destinataires et de statut lu/non lu. La table `notification` actuelle cible un groupe ou l’ensemble des étudiants et n’a pas de suivi individuel. Une fois le contrat approuvé, Laila conserve la notification interne dans la transaction de publication applicable, et Manar lit les notifications du seul profil courant sur la route convenue. Le chemin qui persiste l’événement détermine ses destinataires et peut appeler `app.locals.pushSender.sendToUser(userId)` après validation de la transaction. Vérifier que l’échec Firebase laisse la notification interne lisible. Le push reste générique, sans note, absence détaillée ou donnée personnelle.

### PDF et transport commun

Le dépôt professeur vérifie l’affectation au dépôt et à la liste, tandis que le fichier est résolu ensuite par `express.static`. Le catalogue étudiant et son PDF embarqué sont des données de démonstration. L’attestation ne dispose d’aucune référence de fichier. Le remplacement suppose un identifiant de ressource déjà autorisé par la route métier, une résolution dans un répertoire privé par le serveur, un type `application/pdf` et des limites de taille. Le chemin reçu du client ne doit jamais déterminer le fichier sur disque. La lecture par `SessionHttpClient.downloadPdf` doit conserver la session et refuser les redirections. Valider un propriétaire, un autre groupe, un mauvais rôle et une session absente sur le remplacement avant de retirer le montage statique.

Les trois espaces affichent leurs destinations Auth. Les lectures et écritures décrites ci-dessus ont été testées via l’API sur un jeu fictif. La recette métier complète depuis les écrans reste à faire.
