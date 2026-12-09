// Requêtes SQL de l'espace administrateur (référentiel académique et affectations).
// Les colonnes sont renommées (AS) pour renvoyer le JSON attendu par Flutter.

// Transforme une erreur PostgreSQL en erreur métier compréhensible.
// 23505 = valeur déjà existante, 23503 = clé étrangère, 23514 = contrainte CHECK.
function toBusinessError(error, foreignKeyCode) {
  if (error.code === '23505') return new Error('DUPLICATE');
  if (error.code === '23503') return new Error(foreignKeyCode);
  if (error.code === '23514') return new Error('INVALID_VALUE');
  return error;
}

const SELECT_MODULES = `
  SELECT m.id_module AS id, m.intitule AS name, m.code,
         m.id_filiere AS "filiereId", m.id_semestre AS "semesterId",
         f.nom AS "filiereName", s.nom AS "semesterName"
  FROM module m
  JOIN filiere f ON f.id_filiere = m.id_filiere
  JOIN semestre s ON s.id_semestre = m.id_semestre`;

const SELECT_GROUPES = `
  SELECT g.id_groupe AS id, g.nom AS name,
         g.id_filiere AS "filiereId", f.nom AS "filiereName"
  FROM groupe g
  JOIN filiere f ON f.id_filiere = g.id_filiere`;

const SELECT_AFFECTATIONS = `
  SELECT a.id_affectation AS id,
         a.id_professeur AS "teacherId",
         a.id_module AS "moduleId",
         a.id_groupe AS "groupId",
         u.prenom || ' ' || u.nom AS "teacherName",
         m.intitule AS "moduleName",
         g.nom AS "groupName"
  FROM affectation a
  JOIN professeur p ON p.id_professeur = a.id_professeur
  JOIN utilisateur u ON u.id_utilisateur = p.id_utilisateur
  JOIN module m ON m.id_module = a.id_module
  JOIN groupe g ON g.id_groupe = a.id_groupe`;

export function createAdminRepository(pool) {
  // Exécute une requête et renvoie la première ligne (ou null).
  async function one(sql, params, foreignKeyCode = 'REFERENCE_NOT_FOUND') {
    try {
      const result = await pool.query(sql, params);
      return result.rows[0] ?? null;
    } catch (error) {
      throw toBusinessError(error, foreignKeyCode);
    }
  }

  // Supprime une ligne. Renvoie false si l'identifiant n'existe pas.
  async function remove(sql, id) {
    try {
      const result = await pool.query(sql, [id]);
      return result.rowCount > 0;
    } catch (error) {
      throw toBusinessError(error, 'IN_USE');
    }
  }

  return {
    async createAccount({
  firstName,
  lastName,
  email,
  passwordHash,
  role,
  groupId,
  speciality,
}) {
  if (role !== 'etudiant' && role !== 'professeur') {
    throw new Error('INVALID_ACCOUNT');
  }

  const client = await pool.connect();
  let discard = false;

  try {
    await client.query('BEGIN');

    const user = await client.query(
      `INSERT INTO utilisateur (
         nom, prenom, email, mot_de_passe,
         role, changement_mdp_requis
       )
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING id_utilisateur`,
      [
        lastName,
        firstName,
        email,
        passwordHash,
        role,
      ],
    );

    const userId = user.rows[0].id_utilisateur;
    let profile;

    if (role === 'etudiant') {
      profile = await client.query(
        `INSERT INTO etudiant (
           id_utilisateur, id_groupe
         )
         VALUES ($1, $2)
         RETURNING id_etudiant AS id,
                   id_groupe AS "groupId"`,
        [userId, groupId],
      );
    } else {
      profile = await client.query(
        `INSERT INTO professeur (
           id_utilisateur, specialite
         )
         VALUES ($1, $2)
         RETURNING id_professeur AS id,
                   specialite AS speciality`,
        [userId, speciality],
      );
    }

    await client.query('COMMIT');

    return {
      ...profile.rows[0],
      firstName,
      lastName,
      email,
    };
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      discard = true;
    }

    throw toBusinessError(error, 'REFERENCE_NOT_FOUND');
  } finally {
    client.release(discard);
  }
},
    async updateAccount(id, { role, firstName, lastName, email, groupId, speciality }) {
      const student = role === 'etudiant';
      const profile = student ? 'etudiant' : 'professeur';
      const field = student ? 'id_groupe' : 'specialite';
      const property = student ? 'groupId' : 'speciality';
      return one(
        `WITH selected AS (
           SELECT u.id_utilisateur, u.email FROM utilisateur u
           JOIN ${profile} p USING (id_utilisateur)
           WHERE p.id_${profile} = $1 AND u.role = $6 FOR UPDATE OF u
         ), identity AS (
           UPDATE utilisateur u SET prenom = $2, nom = $3, email = $4
           FROM selected s WHERE u.id_utilisateur = s.id_utilisateur
           RETURNING u.id_utilisateur, u.prenom, u.nom, u.email, s.email AS previous_email
         ), invalid_links AS (
           UPDATE reinitialisation_mdp r SET date_revocation = clock_timestamp()
           FROM identity i WHERE r.id_utilisateur = i.id_utilisateur AND i.email <> i.previous_email
             AND r.date_utilisation IS NULL AND r.date_revocation IS NULL
         )
         UPDATE ${profile} p SET ${field} = $5 FROM identity i WHERE p.id_utilisateur = i.id_utilisateur
         RETURNING p.id_${profile} AS id, i.prenom AS "firstName", i.nom AS "lastName",
                   i.email, p.${field} AS "${property}"`,
        [id, firstName, lastName, email, student ? groupId : speciality, role],
      );
    },
    // ---------- Filières ----------
    async getFilieres() {
      const result = await pool.query(
        `SELECT id_filiere AS id, nom AS name,
                COALESCE(description, '') AS description
         FROM filiere
         ORDER BY nom`,
      );
      return result.rows;
    },

    createFiliere({ name, description }) {
      return one(
        `INSERT INTO filiere (nom, description)
         VALUES ($1, $2)
         RETURNING id_filiere AS id, nom AS name,
                   COALESCE(description, '') AS description`,
        [name, description],
      );
    },

    updateFiliere(id, { name, description }) {
      return one(
        `UPDATE filiere SET nom = $2, description = $3
         WHERE id_filiere = $1
         RETURNING id_filiere AS id, nom AS name,
                   COALESCE(description, '') AS description`,
        [id, name, description],
      );
    },

    deleteFiliere(id) {
      return remove('DELETE FROM filiere WHERE id_filiere = $1', id);
    },

    // ---------- Semestres ----------
    async getSemestres() {
      const result = await pool.query(
        `SELECT id_semestre AS id, nom AS name,
                to_char(date_debut, 'YYYY-MM-DD') AS "startDate",
                to_char(date_fin, 'YYYY-MM-DD') AS "endDate"
         FROM semestre
         ORDER BY date_debut`,
      );
      return result.rows;
    },

    createSemestre({ name, startDate, endDate }) {
      return one(
        `INSERT INTO semestre (nom, date_debut, date_fin)
         VALUES ($1, $2, $3)
         RETURNING id_semestre AS id, nom AS name,
                   to_char(date_debut, 'YYYY-MM-DD') AS "startDate",
                   to_char(date_fin, 'YYYY-MM-DD') AS "endDate"`,
        [name, startDate, endDate],
      );
    },

    updateSemestre(id, { name, startDate, endDate }) {
      return one(
        `UPDATE semestre SET nom = $2, date_debut = $3, date_fin = $4
         WHERE id_semestre = $1
         RETURNING id_semestre AS id, nom AS name,
                   to_char(date_debut, 'YYYY-MM-DD') AS "startDate",
                   to_char(date_fin, 'YYYY-MM-DD') AS "endDate"`,
        [id, name, startDate, endDate],
      );
    },

    deleteSemestre(id) {
      return remove('DELETE FROM semestre WHERE id_semestre = $1', id);
    },

    // ---------- Modules ----------
    async getModules() {
      const result = await pool.query(`${SELECT_MODULES} ORDER BY m.code`);
      return result.rows;
    },

    async createModule({ name, code, filiereId, semesterId }) {
      const created = await one(
        `INSERT INTO module (intitule, code, id_filiere, id_semestre)
         VALUES ($1, $2, $3, $4)
         RETURNING id_module`,
        [name, code, filiereId, semesterId],
      );
      return one(`${SELECT_MODULES} WHERE m.id_module = $1`, [created.id_module]);
    },

    async updateModule(id, { name, code, filiereId, semesterId }) {
      const updated = await one(
        `UPDATE module
         SET intitule = $2, code = $3, id_filiere = $4, id_semestre = $5
         WHERE id_module = $1
         RETURNING id_module`,
        [id, name, code, filiereId, semesterId],
      );
      if (!updated) return null;
      return one(`${SELECT_MODULES} WHERE m.id_module = $1`, [id]);
    },

    deleteModule(id) {
      return remove('DELETE FROM module WHERE id_module = $1', id);
    },

    // ---------- Groupes ----------
    async getGroupes() {
      const result = await pool.query(`${SELECT_GROUPES} ORDER BY f.nom, g.nom`);
      return result.rows;
    },

    async createGroupe({ name, filiereId }) {
      const created = await one(
        `INSERT INTO groupe (nom, id_filiere)
         VALUES ($1, $2)
         RETURNING id_groupe`,
        [name, filiereId],
      );
      return one(`${SELECT_GROUPES} WHERE g.id_groupe = $1`, [created.id_groupe]);
    },

    async updateGroupe(id, { name, filiereId }) {
      const updated = await one(
        `UPDATE groupe SET nom = $2, id_filiere = $3
         WHERE id_groupe = $1
         RETURNING id_groupe`,
        [id, name, filiereId],
      );
      if (!updated) return null;
      return one(`${SELECT_GROUPES} WHERE g.id_groupe = $1`, [id]);
    },

    deleteGroupe(id) {
      return remove('DELETE FROM groupe WHERE id_groupe = $1', id);
    },

    // ---------- Affectations professeur -> module -> groupe ----------
    async getAffectations() {
      const result = await pool.query(
        `${SELECT_AFFECTATIONS} ORDER BY m.intitule, g.nom`,
      );
      return result.rows;
    },

    async createAffectation({ teacherId, moduleId, groupId }) {
      const created = await one(
        `INSERT INTO affectation (id_professeur, id_module, id_groupe)
         VALUES ($1, $2, $3)
         RETURNING id_affectation`,
        [teacherId, moduleId, groupId],
      );
      return one(
        `${SELECT_AFFECTATIONS} WHERE a.id_affectation = $1`,
        [created.id_affectation],
      );
    },

    async updateAffectation(id, { teacherId, moduleId, groupId }) {
      const updated = await one(
        `UPDATE affectation
         SET id_professeur = $2, id_module = $3, id_groupe = $4
         WHERE id_affectation = $1
         RETURNING id_affectation`,
        [id, teacherId, moduleId, groupId],
      );
      if (!updated) return null;
      return one(`${SELECT_AFFECTATIONS} WHERE a.id_affectation = $1`, [id]);
    },

    deleteAffectation(id) {
      return remove('DELETE FROM affectation WHERE id_affectation = $1', id);
    },

    // ---------- Tableau de bord : compteurs réels ----------
    async getDashboard() {
      const result = await pool.query(
        `SELECT (SELECT COUNT(*) FROM etudiant)::int AS students,
                (SELECT COUNT(*) FROM professeur)::int AS teachers,
                (SELECT COUNT(*) FROM filiere)::int AS filieres,
                (SELECT COUNT(*) FROM groupe)::int AS "groups",
                (SELECT COUNT(*) FROM module)::int AS modules,
                (SELECT COUNT(*) FROM demande_attestation
                  WHERE statut = 'pending')::int AS "pendingAttestations"`,
      );
      return result.rows[0];
    },

    // ---------- Listes nécessaires aux écrans d'affectation ----------
    async getProfesseurs() {
      const result = await pool.query(
        `SELECT p.id_professeur AS id, u.prenom AS "firstName",
                u.nom AS "lastName", u.email,
                COALESCE(p.specialite, '') AS speciality
         FROM professeur p
         JOIN utilisateur u ON u.id_utilisateur = p.id_utilisateur
         ORDER BY u.nom, u.prenom`,
      );
      return result.rows;
    },

    async getEtudiants() {
      const result = await pool.query(
        `SELECT e.id_etudiant AS id, u.prenom AS "firstName",
                u.nom AS "lastName", u.email,
                e.id_groupe AS "groupId",
                COALESCE(g.nom, '') AS "groupName",
                COALESCE(f.nom, '') AS "filiereName"
         FROM etudiant e
         JOIN utilisateur u ON u.id_utilisateur = e.id_utilisateur
         LEFT JOIN groupe g ON g.id_groupe = e.id_groupe
         LEFT JOIN filiere f ON f.id_filiere = g.id_filiere
         ORDER BY u.nom, u.prenom`,
      );
      return result.rows;
    },

    // Affecte un étudiant à un groupe (groupId = null : retire du groupe).
    async setStudentGroup(studentId, groupId) {
      const row = await one(
        `UPDATE etudiant SET id_groupe = $2
         WHERE id_etudiant = $1
         RETURNING id_etudiant`,
        [studentId, groupId],
      );
      return row !== null;
    },
  };
}