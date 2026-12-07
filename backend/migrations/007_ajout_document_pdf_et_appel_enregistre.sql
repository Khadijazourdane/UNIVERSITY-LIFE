ALTER TABLE demande_attestation
  ADD COLUMN IF NOT EXISTS document_pdf TEXT;

ALTER TABLE seance
  ADD COLUMN IF NOT EXISTS appel_enregistre_le TIMESTAMP;