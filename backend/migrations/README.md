# Migrations PostgreSQL

- `001_schema.sql` : création des tables, relations et contraintes (proposition à
  valider avec l'équipe, voir `docs/base-de-donnees.md`).
- `007_ajout_document_pdf_et_appel_enregistre.sql` : ajoute la colonne texte
  `demande_attestation.document_pdf`, utilisée pour stocker le PDF en Base64,
  et le champ de suivi de l’appel dans `seance`.

Ordre d'application : les fichiers numérotés, du plus petit au plus grand, sur une
base vide. Données de test : `npm run db:seed`.
