export function createTeacherRepository(pool) {
  return {
    async findTeacherId(userId) {
      const result = await pool.query(
        `SELECT id_professeur
         FROM professeur
         WHERE id_utilisateur = $1`,
        [userId],
      );

      return result.rows[0]?.id_professeur ?? null;
    },

    async getModules(teacherId) {
      const result = await pool.query(
        `SELECT DISTINCT
           m.id_module,
           m.intitule,
           a.id_affectation,
           g.id_groupe,
           g.nom AS groupe
         FROM affectation a
         JOIN module m ON m.id_module = a.id_module
         JOIN groupe g ON g.id_groupe = a.id_groupe
         WHERE a.id_professeur = $1
         ORDER BY m.intitule`,
        [teacherId],
      );

      return result.rows;
    },

    async getStudents(teacherId, moduleId) {
      const result = await pool.query(
        `SELECT DISTINCT
           e.id_etudiant,
           u.nom,
           u.prenom,
           u.email,
           g.nom AS groupe,
           f.nom AS filiere
         FROM affectation a
         JOIN groupe g ON g.id_groupe = a.id_groupe
         JOIN etudiant e ON e.id_groupe = g.id_groupe
         JOIN utilisateur u ON u.id_utilisateur = e.id_utilisateur
         JOIN filiere f ON f.id_filiere = g.id_filiere
         WHERE a.id_professeur = $1
           AND a.id_module = $2
         ORDER BY u.nom, u.prenom`,
        [teacherId, moduleId],
      );

      return result.rows;
    },

    async getGrades(teacherId, moduleId) {
      const result = await pool.query(
        `SELECT n.id_note, n.id_etudiant,
                n.type_evaluation, n.valeur ,n.publiee
         FROM note n
         WHERE n.id_module = $1
           AND EXISTS (
             SELECT 1 FROM affectation a
             WHERE a.id_module = n.id_module
               AND a.id_professeur = $2
           )
         ORDER BY n.id_etudiant`,
         
        [moduleId, teacherId],
      );

      return result.rows;
    },

    async saveGrades(teacherId, moduleId, grades) {
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        const assignment = await client.query(
          `SELECT 1 FROM affectation
           WHERE id_professeur = $1 AND id_module = $2
           LIMIT 1`,
          [teacherId, moduleId],
        );

        if (!assignment.rowCount) {
          throw new Error('MODULE_NOT_ASSIGNED');
        }

        for (const grade of grades) {
          const student = await client.query(
            `SELECT 1
             FROM affectation a
             JOIN groupe g ON g.id_groupe = a.id_groupe
             JOIN etudiant e ON e.id_groupe = g.id_groupe
             WHERE a.id_professeur = $1
               AND a.id_module = $2
               AND e.id_etudiant = $3`,
            [teacherId, moduleId, grade.studentId],
          );

          if (!student.rowCount) {
            throw new Error('STUDENT_NOT_ASSIGNED');
          }

          // Mise à jour si la note existe déjà, sinon insertion
          // (évite les doublons quand le professeur enregistre deux fois).
          const updated = await client.query(
            `UPDATE note
             SET valeur = $4
             WHERE id_etudiant = $1
               AND id_module = $2
               AND type_evaluation = $3`,
            [
              grade.studentId,
              moduleId,
              grade.type,
              grade.value,
            ],
          );

          if (!updated.rowCount) {
            await client.query(
              `INSERT INTO note
                 (id_etudiant, id_module, type_evaluation, valeur)
               VALUES ($1, $2, $3, $4)`,
              [
                grade.studentId,
                moduleId,
                grade.type,
                grade.value,
              ],
            );
          }
        }

        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
        // Publie toutes les notes du module pour les étudiants des groupes
    // du professeur. Retourne le nombre de notes publiées.
    async publishGrades(teacherId, moduleId) {
      const assignment = await pool.query(
        `SELECT 1 FROM affectation
         WHERE id_professeur = $1 AND id_module = $2
         LIMIT 1`,
        [teacherId, moduleId],
      );

      if (!assignment.rowCount) {
        throw new Error('MODULE_NOT_ASSIGNED');
      }

      const result = await pool.query(
        `UPDATE note n
         SET publiee = TRUE
         WHERE n.id_module = $2
           AND n.id_etudiant IN (
             SELECT e.id_etudiant
             FROM affectation a
             JOIN etudiant e ON e.id_groupe = a.id_groupe
             WHERE a.id_professeur = $1
               AND a.id_module = $2
           )`,
        [teacherId, moduleId],
      );

      return result.rowCount;
    },

    async getSessions(teacherId, moduleId) {
      const result = await pool.query(
        `SELECT s.id_seance, s.date_seance, s.type,
                g.id_groupe, g.nom AS groupe
         FROM seance s
         JOIN affectation a
           ON a.id_affectation = s.id_affectation
         JOIN groupe g ON g.id_groupe = a.id_groupe
         WHERE a.id_professeur = $1
           AND a.id_module = $2
         ORDER BY s.date_seance`,
        [teacherId, moduleId],
      );

      return result.rows;
    },

    // Présences déjà enregistrées pour une séance : tous les étudiants
    // du groupe de la séance, présents sauf s'ils ont une absence.
    async getAttendance(teacherId, sessionId) {
      const session = await pool.query(
        `SELECT a.id_groupe
         FROM seance s
         JOIN affectation a
           ON a.id_affectation = s.id_affectation
         WHERE s.id_seance = $1
           AND a.id_professeur = $2`,
        [sessionId, teacherId],
      );

      if (!session.rowCount) {
        throw new Error('SESSION_NOT_ASSIGNED');
      }

      const result = await pool.query(
        `SELECT e.id_etudiant,
                (ab.id_etudiant IS NULL) AS "isPresent"
         FROM etudiant e
         LEFT JOIN absence ab
           ON ab.id_etudiant = e.id_etudiant
          AND ab.id_seance = $1
         WHERE e.id_groupe = $2
         ORDER BY e.id_etudiant`,
        [sessionId, session.rows[0].id_groupe],
      );

      return result.rows;
    },

    async saveAttendance(teacherId, sessionId, records) {
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        const session = await client.query(
          `SELECT s.id_seance, a.id_groupe
           FROM seance s
           JOIN affectation a
             ON a.id_affectation = s.id_affectation
           WHERE s.id_seance = $1
             AND a.id_professeur = $2`,
          [sessionId, teacherId],
        );

        if (!session.rowCount) {
          throw new Error('SESSION_NOT_ASSIGNED');
        }

        for (const record of records) {
          const student = await client.query(
            `SELECT 1 FROM etudiant
             WHERE id_etudiant = $1
               AND id_groupe = $2`,
            [record.studentId, session.rows[0].id_groupe],
          );

          if (!student.rowCount) {
            throw new Error('STUDENT_NOT_ASSIGNED');
          }

          if (record.isPresent) {
            await client.query(
              `DELETE FROM absence
               WHERE id_etudiant = $1 AND id_seance = $2`,
              [record.studentId, sessionId],
            );
          } else {
            await client.query(
              `INSERT INTO absence
                (id_etudiant, id_seance, justifiee)
               SELECT $1::int, $2::int, FALSE
               WHERE NOT EXISTS (
                 SELECT 1 FROM absence
                 WHERE id_etudiant = $1::int
                   AND id_seance = $2::int
               )`,
              [record.studentId, sessionId],
            );
          }
        }

        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },

    async getCourses(teacherId, moduleId) {
      const result = await pool.query(
        `SELECT c.id_cours, c.titre,
                c.fichier_pdf, c.date_publication,
                g.nom AS groupe
         FROM cours c
         JOIN affectation a
           ON a.id_affectation = c.id_affectation
         JOIN groupe g ON g.id_groupe = a.id_groupe
         WHERE a.id_professeur = $1
           AND a.id_module = $2
         ORDER BY c.date_publication DESC`,
        [teacherId, moduleId],
      );

      return result.rows;
    },

    async publishCourse(teacherId, assignmentId, title, filePath) {
      const result = await pool.query(
        `INSERT INTO cours
          (id_affectation, titre, fichier_pdf, date_publication)
         SELECT id_affectation, $3, $4, CURRENT_TIMESTAMP
         FROM affectation
         WHERE id_affectation = $1
           AND id_professeur = $2
         RETURNING *`,
        [assignmentId, teacherId, title, filePath],
      );

      return result.rows[0] ?? null;
    },

    async deleteCourse(teacherId, courseId) {
      const result = await pool.query(
        `DELETE FROM cours c
         USING affectation a
         WHERE c.id_affectation = a.id_affectation
           AND c.id_cours = $1
           AND a.id_professeur = $2
         RETURNING c.id_cours`,
        [courseId, teacherId],
      );

      return result.rowCount > 0;
    },
  };
}