## Installation

Depuis `backend/`. Deux profils restent séparés : la base locale pour le développement et les seeds, et la base Neon partagée.

### Base locale (développement et données de test)

1. Copier `.env.example` en `.env`, puis renseigner `PGHOST=localhost`, `PGDATABASE`, `PGUSER` et `PGPASSWORD`. Ne jamais publier `.env`.
2. Avec le rôle propriétaire, appliquer les migrations dans l'ordre, une seule fois chacune : `001` à `007` dans `migrations/`. Créer le rôle `university_life_app` (LOGIN, sans superutilisateur) avant `005`. Le détail de chaque fichier est dans `migrations/README.md`.
3. Vérifier la connexion : `npm run db:check`.
4. Charger les données, avec un mot de passe temporaire choisi par la personne qui exécute (12 caractères minimum, jamais écrit dans le dépôt). Les deux scripts refusent une base distante :
   - comptes de test (admin, professeurs, étudiants) : `SEED_PASSWORD="..." npm run db:seed`
   - données de démonstration ADIA, IL et SISE du semestre S5 : `SEED_PASSWORD="..." node --env-file-if-exists=.env scripts/seed-demo-s5.js`
5. Lancer le serveur : `npm start`.

Les comptes créés par `seed-demo-s5.js` ont un mot de passe temporaire : le changement est obligatoire à la première connexion.

### Base Neon partagée

- Aucun seed sur Neon. Tout peuplement doit être décidé avec l'équipe.
- Express se connecte avec le rôle applicatif `university_life_app`, jamais avec le propriétaire, avec `PGSSLMODE=verify-full` et `PGCHANNELBINDING=prefer`.
- Les migrations sont appliquées avec le rôle propriétaire après vérification du schéma réel. L'audit en lecture seule et les droits sont décrits dans `docs/postgresql-neon.md`.
- Les mots de passe et les chaînes de connexion se transmettent par un canal privé, jamais dans le dépôt.

## Dictionnaire des tables

| Table | Colonnes principales | Relations et contraintes |
| --- | --- | --- |
| `utilisateur` | id_utilisateur, nom, prenom, email, mot_de_passe, role | email unique et en minuscules ; role ∈ etudiant, professeur, admin |
| `filiere` | id_filiere, nom, description | nom unique |
| `semestre` | id_semestre, nom, date_debut, date_fin | nom unique ; date_fin > date_debut |
| `groupe` | id_groupe, nom, id_filiere | FK filiere ; (nom, filiere) unique |
| `module` | id_module, code, intitule, id_filiere, id_semestre | FK filiere, semestre ; code unique |
| `etudiant` | id_etudiant, id_utilisateur, id_groupe | FK utilisateur (unique), groupe (nullable) |
| `professeur` | id_professeur, id_utilisateur, specialite | FK utilisateur (unique) |
| `affectation` | id_affectation, id_professeur, id_module, id_groupe | FK vers les trois ; (professeur, module, groupe) unique |
| `seance` | id_seance, id_affectation, date_seance, heure_debut, heure_fin, salle, type | FK affectation ; type ∈ cours, td, tp |
| `absence` | id_absence, id_etudiant, id_seance, justifiee | FK etudiant, seance ; (etudiant, seance) unique |
| `note` | id_note, id_etudiant, id_module, type_evaluation, valeur, publiee | valeur entre 0 et 20 ; type ∈ ds, tp, examen ; unique par étudiant, module et type |
| `cours` | id_cours, id_affectation, titre, fichier_pdf, date_publication | FK affectation |
| `emploi_du_temps` | id_emploi, id_groupe, id_affectation, jour, heure_debut, heure_fin, salle | FK groupe, affectation ; heure_fin > heure_debut |
| `demande_attestation` | id_demande, id_etudiant, type, date_demande, statut, motif_refus | statut ∈ pending, accepted, refused |
| `notification` | id_notification, titre, message, date_envoi, id_groupe | id_groupe NULL = tous les étudiants |

Règle de suppression : les liens du référentiel (filière, semestre, module, groupe,
affectation) sont en `RESTRICT`. On ne peut pas supprimer un élément encore utilisé
(l'API répond `409`). Les profils `etudiant` et `professeur` suivent leur compte
(`ON DELETE CASCADE`).

## API Administration (`/api/admin`, rôle `admin`, Bearer)

| Ressource | Routes | Corps JSON |
| --- | --- | --- |
| Filières | GET, POST `/filieres` ; PUT, DELETE `/filieres/:id` | `name`, `description` |
| Semestres | GET, POST `/semestres` ; PUT, DELETE `/semestres/:id` | `name`, `startDate`, `endDate` (AAAA-MM-JJ) |
| Modules | GET, POST `/modules` ; PUT, DELETE `/modules/:id` | `name`, `code`, `filiereId`, `semesterId` |
| Groupes | GET, POST `/groupes` ; PUT, DELETE `/groupes/:id` | `name`, `filiereId` |
| Affectations | GET, POST `/affectations` ; PUT, DELETE `/affectations/:id` | `teacherId`, `moduleId`, `groupId` |
| Listes | GET `/professeurs`, GET `/etudiants` | lecture seule |
| Étudiant → groupe | PUT `/etudiants/:id/groupe` | `groupId` (vide ou null = sans groupe) |

Codes : `201` création, `204` suppression, `400` données invalides ou élément lié
inexistant, `401` sans session, `403` mauvais rôle, `404` introuvable, `409` doublon
ou élément utilisé. Les clés JSON sont celles des modèles Flutter (`id`, `name`,
`filiereName`...).

## Tests

- `npm test` : lance tous les tests, dont `admin.service.test.js` (validation) et
  `admin.http.test.js` (rôles et codes HTTP, avec un faux dépôt).
- Test manuel avec la base de test (remplacer `<jeton>` par l'`accessToken` renvoyé
  par `POST /api/auth/login` du compte `admin@edu.uiz.ac.ma`) :

```powershell
curl.exe -i -H "Authorization: Bearer <jeton>" https://127.0.0.1:3001/api/admin/filieres
```

Vérifier pour chaque ressource : liste (200), création (201), doublon (409),
modification (200), suppression d'un élément libre (204), suppression d'un élément
utilisé (409), puis la même route avec le jeton `etu1@` (403).

## Points d'intégration avec le tableau de bord Flutter

1. `AdminApi` utilise `http://127.0.0.1:3000`, des chemins `/admin/...` et aucune
   authentification. Le backend écoute sur le port `3001`, sous `/api/admin/...`, et
   exige le Bearer. Il faut brancher `AdminApi` sur le client réseau commun.
2. Le formulaire d'affectation n'envoie pas `groupId`, mais la table `affectation`
   l’exige (séances, cours et notes en dépendent). Ajouter une liste de groupes au
   formulaire. Sans cela, l'API répond `400 INVALID_ASSIGNMENT`.
3. Le formulaire de semestre accepte une date de fin égale à la date de début ;
   l'API et la base exigent une fin strictement après le début.
4. Hors périmètre prioritaire, donc sans API pour l'instant : comptes étudiants et
   professeurs (création, modification), emplois du temps, séances, attestations,
   notifications. Leurs tables existent déjà.