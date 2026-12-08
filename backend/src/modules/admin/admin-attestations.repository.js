export function createAdminAttestationsRepository(pool, businessNotifications) {
  return {
    async list() {
      const { rows } = await pool.query(
        `SELECT d.id_demande AS id, d.type, d.statut AS status,
                CONCAT_WS(' ', u.prenom, u.nom) AS "studentName",
                TO_CHAR(d.date_demande, 'DD/MM/YYYY HH24:MI') AS "requestedAt",
                d.motif_refus AS reason,
                (d.document_pdf IS NOT NULL) AS "pdfAvailable"
         FROM demande_attestation d
         JOIN etudiant e ON e.id_etudiant = d.id_etudiant
         JOIN utilisateur u ON u.id_utilisateur = e.id_utilisateur
         ORDER BY d.date_demande DESC, d.id_demande DESC`,
      );
      return rows;
    },

    async publish(requestId, pdf) {
      const { value } = await businessNotifications.commit(async (client) => {
        const { rows: [student] } = await client.query(
          `UPDATE demande_attestation d
           SET statut = 'accepted', document_pdf = $2, motif_refus = NULL
           FROM etudiant e
           WHERE d.id_demande = $1 AND e.id_etudiant = d.id_etudiant
             AND d.statut IN ('pending', 'accepted') AND d.document_pdf IS NULL
           RETURNING e.id_utilisateur`,
          [requestId, pdf.toString('base64')],
        );
        if (!student) return { value: false };
        return {
          value: true,
          notification: {
            title: 'Attestation disponible',
            message: 'Une attestation est disponible dans votre espace étudiant.',
            audience: { userIds: [student.id_utilisateur] },
          },
        };
      });
      return value;
    },

    async refuse(requestId, reason) {
      const { rowCount } = await pool.query(
        `UPDATE demande_attestation
         SET statut = 'refused', motif_refus = $2
         WHERE id_demande = $1 AND statut = 'pending'`,
        [requestId, reason || null],
      );
      return rowCount === 1;
    },
  };
}
