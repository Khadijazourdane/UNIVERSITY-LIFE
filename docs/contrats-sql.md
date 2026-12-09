# Contrats SQL communs

Ce document fixe ce que chaque espace (admin, professeur, étudiant, authentification) peut lire et écrire dans PostgreSQL. Il est établi à partir des migrations `001` à `007` et des requêtes réelles du backend.

## Règles communes

1. Express se connecte avec le rôle applicatif `university_life_app` : lecture et écriture des données (DML), aucune modification de schéma.
2. Le schéma change uniquement par une migration numérotée, ajoutée au dépôt et appliquée avec le rôle propriétaire. Une migration appliquée n'est jamais modifiée : on en ajoute une nouvelle.
3. Avant d'ajouter une table ou une colonne, la demande est discutée avec la personne responsable de la base, qui la valide et l'applique sur Neon.
4. Une table a un responsable d'écriture principal (voir la matrice). Un autre espace qui doit y écrire le signale avant de coder.
5. Les requêtes sont paramétrées (`$1`, `$2`). Aucune valeur n'est concaténée dans le SQL.
6. Les comptes et données de test restent sur une base locale. Les mots de passe et chaînes de connexion ne sont jamais dans le dépôt.

## Matrice des accès par table

R = lecture, W = écriture (INSERT, UPDATE ou DELETE). Relevée dans le code du backend.

| Table | Admin | Professeur | Étudiant | Auth | Push |
|---|---|---|---|---|---|
| utilisateur | RW | R | | RW | R |
| etudiant | RW | R | R | | R |
| professeur | RW | R | | | |
| filiere | RW | R | | | |
| semestre | RW | | | | |
| groupe | RW | R | | | |
| module | RW | R | R | | |
| affectation | RW | R | R | | |
| seance | RW | RW | R | | |
| emploi_du_temps | RW | R | R | | |
| absence | R | RW | R | | |
| note | | RW | R | | |
| cours | | RW | R | | |
| demande_attestation | RW | | RW | | |
| notification | R (annonces) | R | R | | W |
| notification_lecture | | RW | | | |
| reinitialisation_mdp | W | | | RW | |
| appareil | | | | | RW |

Toutes les tables utilisées par le code existent dans les migrations.

## Colonnes et valeurs autorisées

- **utilisateur** : `id_utilisateur`, `nom`, `prenom`, `email` (unique, en minuscules), `mot_de_passe` (haché), `role` (`etudiant`, `professeur`, `admin`), `changement_mdp_requis`.
- **filiere** : `id_filiere`, `nom` (unique), `description`.
- **semestre** : `id_semestre`, `nom` (unique), `date_debut`, `date_fin` (strictement après `date_debut`).
- **groupe** : `id_groupe`, `nom`, `id_filiere` (unique par `nom` et `id_filiere`).
- **module** : `id_module`, `code` (unique), `intitule`, `id_filiere`, `id_semestre`.
- **etudiant** : `id_etudiant`, `id_utilisateur` (unique), `id_groupe`.
- **professeur** : `id_professeur`, `id_utilisateur` (unique), `specialite`.
- **affectation** : `id_affectation`, `id_professeur`, `id_module`, `id_groupe` (combinaison unique).
- **seance** : `id_seance`, `id_affectation`, `date_seance`, `heure_debut`, `heure_fin` (après `heure_debut`), `salle`, `type` (`cours`, `td`, `tp`), `appel_enregistre_le`.
- **emploi_du_temps** : `id_emploi`, `id_groupe`, `id_affectation`, `jour` (`lundi` à `samedi`), `heure_debut`, `heure_fin`, `salle`.
- **absence** : `id_absence`, `id_etudiant`, `id_seance`, `justifiee` (unique par étudiant et séance).
- **note** : `id_note`, `id_etudiant`, `id_module`, `type_evaluation` (`ds`, `tp`, `examen`), `valeur` (0 à 20), `publiee` (unique par étudiant, module et type).
- **cours** : `id_cours`, `id_affectation`, `titre`, `fichier_pdf`, `date_publication`.
- **demande_attestation** : `id_demande`, `id_etudiant`, `type` (`Attestation de scolarité`, `Relevé de notes`, `Attestation de réussite`), `date_demande`, `statut` (`pending`, `accepted`, `refused`), `motif_refus`, `document_pdf`.
- **notification** : `id_notification`, `titre`, `message`, `date_envoi`, `id_groupe`, `id_utilisateur`. Une annonce de l'administration a `id_utilisateur` NULL ; `id_groupe` NULL signifie tous les étudiants.
- **notification_lecture** : `id_notification`, `id_utilisateur`, `date_lecture`.
- **reinitialisation_mdp** : jeton haché à usage unique avec dates de création, d'expiration, d'utilisation et de révocation.
- **appareil** : installation, jeton FCM, plateforme, état actif, dates.

## Points d'attention entre espaces

- **Planning** : l'administration écrit `seance` et `emploi_du_temps`. Le professeur n'écrit dans `seance` que pour enregistrer l'appel (`appel_enregistre_le`, `absence`). Une séance avec appel ne peut plus être modifiée.
- **Affectations** : l'administration est seule à écrire `affectation`. Les autres espaces ne s'appuient que sur les couples professeur, module et groupe existants.
- **Attestations** : l'étudiant crée la demande (`pending`), l'administration la traite (`accepted` avec `document_pdf`, ou `refused` avec `motif_refus`).
- **Comptes** : l'administration crée les lignes `utilisateur`, `etudiant` et `professeur` avec un mot de passe temporaire et `changement_mdp_requis`. L'authentification gère ensuite le mot de passe et la réinitialisation.