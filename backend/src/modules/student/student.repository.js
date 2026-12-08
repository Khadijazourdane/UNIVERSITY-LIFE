export function createStudentRepository(pool) {
  return {
    async getPublishedGrades(userId) {
      const { rows } = await pool.query(
        `SELECT m.intitule AS module, AVG(n.valeur)::double precision AS score
         FROM etudiant e
         JOIN note n ON n.id_etudiant = e.id_etudiant
         JOIN module m ON m.id_module = n.id_module
         WHERE e.id_utilisateur = $1
           AND n.publiee IS TRUE
         GROUP BY m.id_module, m.intitule
         ORDER BY m.intitule, m.id_module`,
        [userId],
      );
      return rows;
    },

    async getAbsences(userId) {
      const { rows } = await pool.query(
        `SELECT m.intitule AS module,
                TO_CHAR(s.date_seance, 'YYYY-MM-DD') AS date,
                a.justifiee AS "isJustified"
         FROM etudiant e
         JOIN absence a ON a.id_etudiant = e.id_etudiant
         JOIN seance s ON s.id_seance = a.id_seance
         JOIN affectation af ON af.id_affectation = s.id_affectation
         JOIN module m ON m.id_module = af.id_module
         WHERE e.id_utilisateur = $1
         ORDER BY s.date_seance DESC, a.id_absence DESC`,
        [userId],
      );
      return rows;
    },

    async getTimetable(userId) {
      const { rows } = await pool.query(
        `SELECT m.intitule AS course,
                INITCAP(t.jour) AS day,
                TO_CHAR(DATE '2000-01-01' + t.heure_debut, 'HH24 "h" MI') AS "startTime",
                TO_CHAR(DATE '2000-01-01' + t.heure_fin, 'HH24 "h" MI') AS "endTime",
                t.salle AS room
         FROM etudiant e
         JOIN emploi_du_temps t ON t.id_groupe = e.id_groupe
         JOIN affectation af ON af.id_affectation = t.id_affectation
                            AND af.id_groupe = t.id_groupe
         JOIN module m ON m.id_module = af.id_module
         WHERE e.id_utilisateur = $1
         ORDER BY ARRAY_POSITION(
           ARRAY['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
           t.jour::text
         ), t.heure_debut, t.id_emploi`,
        [userId],
      );
      return rows;
    },

    async getNotifications(userId) {
      const { rows } = await pool.query(
        `SELECT n.id_notification AS id,
                n.titre AS title,
                n.message,
                n.date_envoi AT TIME ZONE current_setting('TimeZone') AS "sentAt"
         FROM etudiant e
         JOIN notification n ON (
           n.id_utilisateur = e.id_utilisateur
           OR (n.id_utilisateur IS NULL AND (n.id_groupe IS NULL OR n.id_groupe = e.id_groupe))
         )
         WHERE e.id_utilisateur = $1
         ORDER BY n.date_envoi DESC, n.id_notification DESC`,
        [userId],
      );
      return rows;
    },

    async getCourses(userId) {
      const { rows } = await pool.query(
        `SELECT c.id_cours AS id, c.titre AS title, m.intitule AS module
         FROM etudiant e
         JOIN affectation af ON af.id_groupe = e.id_groupe
         JOIN cours c ON c.id_affectation = af.id_affectation
         JOIN module m ON m.id_module = af.id_module
         WHERE e.id_utilisateur = $1
         ORDER BY c.date_publication DESC, c.id_cours DESC`,
        [userId],
      );
      return rows;
    },

    async getCoursePdf(userId, courseId) {
      const { rows } = await pool.query(
        `SELECT c.fichier_pdf
         FROM etudiant e
         JOIN affectation af ON af.id_groupe = e.id_groupe
         JOIN cours c ON c.id_affectation = af.id_affectation
         WHERE e.id_utilisateur = $1
           AND c.id_cours = $2`,
        [userId, courseId],
      );
      return rows[0]?.fichier_pdf ?? null;
    },

    async getAttestations(userId) {
      const { rows } = await pool.query(
        `SELECT d.id_demande AS id, d.type, d.statut AS status,
                (d.statut = 'accepted' AND d.document_pdf IS NOT NULL) AS "pdfAvailable",
                d.date_demande AT TIME ZONE current_setting('TimeZone') AS "requestedAt"
         FROM etudiant e
         JOIN demande_attestation d ON d.id_etudiant = e.id_etudiant
         WHERE e.id_utilisateur = $1
         ORDER BY d.date_demande DESC, d.id_demande DESC`,
        [userId],
      );
      return rows;
    },

    async createAttestation(userId, type) {
      const { rows } = await pool.query(
        `INSERT INTO demande_attestation (id_etudiant, type)
         SELECT e.id_etudiant, $2
         FROM etudiant e
         WHERE e.id_utilisateur = $1
         RETURNING id_demande AS id, type, statut AS status,
                   date_demande AT TIME ZONE current_setting('TimeZone') AS "requestedAt"`,
        [userId, type],
      );
      return rows[0] ?? null;
    },

    async getAttestationPdf(userId, requestId) {
      const { rows } = await pool.query(
        `SELECT d.document_pdf
         FROM etudiant e
         JOIN demande_attestation d ON d.id_etudiant = e.id_etudiant
         WHERE e.id_utilisateur = $1 AND d.id_demande = $2
           AND d.statut = 'accepted' AND d.document_pdf IS NOT NULL`,
        [userId, requestId],
      );
      const encodedPdf = rows[0]?.document_pdf;
      if (typeof encodedPdf !== 'string' || encodedPdf.length > 20 * 1024 * 1024) {
        return null;
      }
      const pdf = Buffer.from(encodedPdf, 'base64');
      return pdf.subarray(0, 5).equals(Buffer.from('%PDF-'))
        && pdf.toString('base64') === encodedPdf ? pdf : null;
    },
  };
}
