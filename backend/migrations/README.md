# Migrations PostgreSQL

Appliquer chaque fichier une seule fois, dans l’ordre, avec le rôle propriétaire. Utiliser `001` sur une base vide. Sur une base existante, reprendre au premier fichier dont l’application a été vérifiée comme manquante.

| Fichier | Effet |
| --- | --- |
| `001_schema.sql` | Schéma métier et utilisateurs |
| `002_add_changement_mdp_requis.sql` | Drapeau du mot de passe temporaire EF-05 |
| `003_create_reinitialisation_mdp.sql` | Récupération par jeton à usage unique EF-06 |
| `004_create_appareil.sql` | Installations et jetons Firebase EF-38 |
| `005_role_applicatif.sql` | Droits SQL. Le rôle `university_life_app` doit avoir été créé par le propriétaire avant cette étape. |
| `006_notifications_destinataire_lecture.sql` | Ciblage individuel et lecture des notifications |
| `007_ajout_document_pdf_et_appel_enregistre.sql` | PDF Base64 des attestations et date d’enregistrement de l’appel |

La PR 13 contient les migrations officielles `002` à `006`. Vérifier le schéma réel et les droits avant toute application sur la base de l’équipe. La contrainte nommée de `006` rend sa réexécution directe inadaptée quand elle est déjà présente. Le [document de coordination](../../docs/coordination-postgresql.md) décrit les différences avec le brouillon initial.

Les seeds et les fixtures Auth/Push sont réservés à une base locale isolée. Pour la mise en service d’un environnement distant et l’audit en lecture seule, suivre le [guide Neon](../../docs/postgresql-neon.md).
