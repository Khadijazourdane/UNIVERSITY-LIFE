# University Life · Conformité du candidat S5

Périmètre du cahier des charges et du complément, du dictionnaire de données, des maquettes Flutter et des migrations officielles 001–007. Les exigences fonctionnelles et non fonctionnelles utilisent les identifiants de la matrice d’audit initiale. Les parcours réels sur le candidat emploient Express HTTPS et PostgreSQL local. Les preuves navigateur et appareil des versions précédentes sont indiquées comme historiques.

**Barème.** V vaut 1 pour un contrat validé par une preuve ciblée. I vaut 0,75 pour un contrat implémenté dont la recette complète reste à réaliser. P vaut 0,5 pour un contrat couvert en partie. M ou B valent 0 pour un contrat manquant ou entièrement bloqué. Chaque ligne EF ou ENF a le même poids. Ce barème mesure la conformité observée et laisse les conditions de mise en service visibles séparément.

Abréviations des preuves. **PG métier** désigne la suite inter-rôles du candidat sur Express HTTPS et PostgreSQL local. **PG Auth** et **PG Push** désignent les suites isolées correspondantes. **Chrome H** désigne une preuve visuelle historique. **Node** et **Flutter** désignent les suites du candidat.

| Exigence | Fonctionnalité | Écran Flutter | Route API sous `/api` | Tables | État | Preuve | Action restante |
| --- | --- | --- | --- | --- | :---: | --- | --- |
| EF-01 | Connexion universitaire | Connexion | POST auth/login | utilisateur | V | PG Auth, PG métier, Flutter | Recette sur hébergement |
| EF-02 | Comptes préparés | Connexion | POST auth/login, POST admin/etudiants et professeurs | utilisateur, professeur, etudiant | V | Six comptes Auth, trois comptes métier temporaires | Préparer les comptes autorisés de l’hébergement |
| EF-03 | Accès réservé aux comptes créés administrativement | Connexion | Routes Auth et admin | utilisateur | V | Revue des routes, rôles testés | — |
| EF-04 | Étudiant, professeur, administrateur | Trois espaces | auth/me, admin, teacher, student | utilisateur, etudiant, professeur | V | PG Auth, PG métier et preuves Chrome H | — |
| EF-05 | Changement initial obligatoire | Changer le mot de passe | auth/change-password | utilisateur | V | Blocage métier, révocation et reconnexion sur PG métier | — |
| EF-06 | Récupération de mot de passe | Mot de passe oublié et réinitialisation | auth/password-recovery/request et reset | utilisateur, reinitialisation_mdp | V | PG Auth et réception SMTP/réinitialisation historiques | Recette réelle de Brevo si hébergé |
| EF-07 | Déconnexion | Compte commun | auth/logout | Session mémoire, appareil | V | PG Auth, PG métier, PG Push et Chrome H | — |
| EF-08 | Navigation selon le rôle | Trois espaces | auth/me | utilisateur | V | Tests Flutter et Chrome H | — |
| EF-09 | Filières | Filières admin | admin/filieres | filiere | I | Raccord SessionHttpClient, tests Node du référentiel | Recette CRUD Web dédiée |
| EF-10 | Groupes | Groupes admin | admin/groupes | groupe, filiere | V | Création réelle et isolation PG métier | — |
| EF-11 | Modules S5 | Modules admin | admin/modules | module, filiere, semestre | I | Tests Node et lecture d’un module S5 réel | Recette CRUD Web dédiée |
| EF-12 | Affectations | Affectations admin | admin/affectations | affectation, professeur, groupe, module | V | Création, modification, doublon et références dans PG métier. Sélection et préremplissage du groupe en Flutter | — |
| EF-13 | Séances datées et créneaux hebdomadaires | Séances et Emplois du temps admin | admin/seances, admin/emplois-du-temps | seance, emploi_du_temps, affectation, absence | V | Création, modification, protection de l’appel et créneaux adjacents. Six collisions concurrentes testées en PG métier et refus sans notification | Valider le croisement des deux calendriers et les réaffectations ultérieures |
| EF-14 | Liste des demandes | Attestations admin | GET admin/attestations | demande_attestation, etudiant | V | Chrome H, pilote réel demandes | — |
| EF-15 | Acceptation et refus | Attestations admin | PUT admin/attestations/:id, POST admin/attestations/:id/pdf | demande_attestation | I | Acceptation concurrente testée sur PG métier | Rejouer le refus complet en interface |
| EF-16 | Dépôt et accès sécurisé à l’attestation | Attestations admin | POST admin/attestations/:id/pdf | demande_attestation.document_pdf | V | PDF exact sur PG métier et Chrome H | — |
| EF-17 | Publication d’annonces | Notifications admin | GET/POST admin/notifications | notification, groupe, etudiant | V | Annonce ciblée et refus de fuite dans PG métier | Politique d’idempotence des nouvelles publications à décider |
| EF-18 | Modules et groupes du professeur | Modules professeur | teacher/modules et students | affectation, groupe, professeur | V | PG métier et tests Node | — |
| EF-19 | Planning professeur | Emploi du temps professeur | teacher/timetable, teacher/modules/:id/sessions | emploi_du_temps, seance, affectation | V | Tests Node et Flutter, séance réelle sur PG métier | — |
| EF-20 | Publication PDF | Supports professeur | POST teacher/courses | cours, affectation | V | PDF exact inter-rôles sur PG métier et Chrome H | Dépôt sur le stockage distant à recetter |
| EF-21 | Liste et accès aux supports | Cours professeur | teacher/modules/:id/courses, teacher/courses/:id/file | cours, affectation | V | Tests Node et Chrome H | — |
| EF-22 | Notes sur 20 | Notes professeur | teacher/modules/:id/grades | note | P | Saisie et publication réelles par type | Confirmer la règle de note finale agrégée si attendue |
| EF-23 | Modification des brouillons et publication | Notes professeur | teacher/modules/:id/grades et grades/publish | note, affectation, etudiant | V | Concurrence, brouillons et groupes vérifiés | — |
| EF-24 | Appel et absences | Appel professeur | teacher/sessions/:id/attendance | absence, seance, etudiant | V | Saisie réelle et refus de supprimer une séance pointée | — |
| EF-25 | Correction de l’appel | Appel professeur | teacher/sessions/:id/attendance | absence, seance | V | Tests Node du dépôt et des corrections | Recette physique Android à réaliser |
| EF-26 | Tableau de bord personnalisé | Accueil étudiant | auth/me, student/timetable, notifications | utilisateur, étudiant et tables métier | V | Chrome H et tests Flutter | — |
| EF-27 | Planning quotidien | Emploi du temps étudiant | student/timetable | emploi_du_temps, affectation, etudiant | V | PG métier et test Flutter Jour | — |
| EF-28 | Planning hebdomadaire | Emploi du temps étudiant | student/timetable | emploi_du_temps, affectation, etudiant | V | PG métier et test Flutter Semaine | — |
| EF-29 | Consultation PDF des cours | Supports étudiant | student/courses et courses/:id/pdf | cours, affectation, etudiant | V | Téléchargement octet pour octet et 404 hors groupe | — |
| EF-30 | Lecture des notes finales | Notes étudiant | student/grades | note, etudiant | P | Seules les notes publiées du compte sont visibles | Même décision métier qu’EF-22 |
| EF-31 | Lecture des absences | Absences étudiant | student/absences | absence, seance, etudiant | V | Appel et isolation prouvés en PG métier | — |
| EF-32 | Demande d’attestation | Demander une attestation | POST student/attestations | demande_attestation, etudiant | V | PostgreSQL local réel et Chrome H | — |
| EF-33 | Suivi des demandes | Attestations étudiant | GET student/attestations | demande_attestation | V | Chrome H et tests d’isolation Node | Rejouer après redémarrage de l’hébergement |
| EF-34 | Téléchargement de l’attestation | Attestations étudiant | student/attestations/:id/pdf | demande_attestation | V | Octets exacts et 404 pour un autre étudiant | — |
| EF-35 | Consultation des annonces | Notifications étudiant | student/notifications | notification, etudiant | V | Groupe et destinataire contrôlés sur PG métier | — |
| EF-36 | Conservation des notifications | Notifications admin, étudiant, professeur | Opérations de publication et lecture | notification | V | Transactions métier, doublons de transition et fournisseur indisponible simulé | Reprise durable des envois à spécifier si exigée |
| EF-37 | Affichage des notifications | Notifications étudiant et professeur | student/notifications, teacher/notifications | notification | V | Chrome H, tests Flutter et PG métier | — |
| EF-38 | Push et comportement des appareils | Compte, bannière et retour | push/installations, auth/login et logout | appareil, notification | P | PG Push, réception jusqu’au worker Web historique, quatre familles de déclencheurs dans PG métier | Bandeau et clic Windows, déclencheurs vers Firebase hébergé, téléphone physique |
| EF-39 | Lecture et état lu/non lu | Notifications professeur et étudiant | teacher/notifications/:id/read | notification_lecture | P | Service professeur persistant testé par Node | Valider le contrat et l’UI côté étudiant |
| ENF-01 | Flutter et Dart | Application | — | — | V | Analyse, tests et build Web | — |
| ENF-02 | Node et Express | — | REST /api | — | V | Node et lancement HTTPS réel | — |
| ENF-03 | PostgreSQL | Tous rôles | Modules métier | 001–007 | V | 24 tests PostgreSQL locaux Auth, Push et métier. TLS 1.3 et compteurs vérifiés en lecture seule sur Neon avant intégration | Recette hébergée sous ENF-04 |
| ENF-04 | REST, JSON et HTTPS déployé | Web et Android | API commune | utilisateur, données métier | P | Version précédente publique sur Cloudflare, alwaysdata et Neon. Tests passerelle et cookies sur le candidat | Recette authentifiée après publication autorisée |
| ENF-05 | Hachage du mot de passe | Auth et comptes admin | auth et admin | utilisateur | V | Argon2id, rollback et refus testés | — |
| ENF-06 | Autorisation par rôle | Trois espaces | Routes protégées | utilisateur | V | 401/403 PG Auth et métier | — |
| ENF-07 | Isolation des données | Notes, PDF, attestations, planning | Student, Teacher et Admin | Profils et relations | V | 404/403 entre groupes et utilisateurs | — |
| ENF-08 | UI responsive | Trois espaces | — | — | P | Maquettes, tests widgets et Chrome. APK de secours ARM64 et signature v2 vérifiés. | Recette globale sur téléphone |
| ENF-09 | Validation des entrées et PDF | Formulaires et supports | Admin, Auth, Teacher | Contraintes 001–007 | V | Rejets HTTP, signature PDF, contrôles de groupe | — |
| ENF-10 | Erreurs réseau et métier | Auth et listes | Erreurs JSON | — | I | Tests isolés et messages de secours | Panne réseau réelle avec installation distante |
| ENF-11 | Git et collaboration | — | — | — | V | PR nº 16 à 21 dans l’historique de main. Candidat isolé issu de `f5d27e5` | Relire la future PR de livraison |
| ENF-12 | Installation et documentation | Démarrage reproductible | /health | Migrations et rôles | P | Installation Node et analyse dans le nouveau worktree | Validation sur un poste séparé et profil cloud |

## Recette et arbitrages

Les cinq [décisions métier](decisions-metier-11-decembre.md) concernent les comptes, la note finale, la lecture individuelle par l’étudiant, les interactions entre calendriers et le rejeu des annonces ou des dépôts. Les bases de recette restent locales. Les comptes de démonstration hébergés sont réservés à une opération ultérieure.

Le score global est **46,5/51, soit 91,2 %** avec 40 V, 4 I et 7 P. Les preuves d’EF-12 et EF-13 progressent au sein de leur statut V. Le périmètre Khadija couvre EF-01 à EF-08, EF-38, ENF-04, ENF-06 et ENF-07. Il obtient **11/12, soit 91,7 %** avec dix V et deux P. La recette hébergée et la validation sur téléphone physique restent ouvertes.

Le tableau de bord administrateur consomme les six compteurs globaux. Les tests Flutter couvrent le chargement, la réponse invalide, la relance après erreur et la navigation vers Groupes. Le complément est relevé hors barème. Les livrables et le retour arrière sont décrits dans le [guide de livraison](livraison-11-decembre.md).

La recette Chrome locale du candidat a établi les sessions cookie via Express puis vérifié l’ouverture, la restauration et la déconnexion des trois rôles sur PostgreSQL. L’emploi du temps étudiant et les six compteurs administrateur ont répondu à travers Flutter Web. La preuve de saisie et de modification du formulaire d’affectation vient du test widget. La suite HTTP inter-rôles couvre le cycle de publication des notes, les absences, le PDF privé et les attestations.
