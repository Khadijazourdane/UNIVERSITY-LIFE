export function createTeacherRepository(pool, businessNotifications) {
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

    // Identité du professeur connecté (jamais le mot de passe).
    async getProfile(teacherId) {
      const result = await pool.query(
        `SELECT p.id_professeur, u.nom, u.prenom, u.email, p.specialite
         FROM professeur p
         JOIN utilisateur u ON u.id_utilisateur = p.id_utilisateur
         WHERE p.id_professeur = $1`,
        [teacherId],
      );

      return result.rows[0] ?? null;
    },

    // Chiffres clés et séances du jour (fuseau du Maroc), limités aux
    // affectations du professeur.
    async getDashboard(teacherId) {
      const counts = await pool.query(
        `SELECT
           (SELECT COUNT(DISTINCT a.id_module)
              FROM affectation a
             WHERE a.id_professeur = $1)::int AS modules,
           (SELECT COUNT(DISTINCT a.id_groupe)
              FROM affectation a
             WHERE a.id_professeur = $1)::int AS groupes,
           (SELECT COUNT(DISTINCT e.id_etudiant)
              FROM affectation a
              JOIN etudiant e ON e.id_groupe = a.id_groupe
             WHERE a.id_professeur = $1)::int AS etudiants,
           (SELECT COUNT(*)
              FROM cours c
              JOIN affectation a ON a.id_affectation = c.id_affectation
             WHERE a.id_professeur = $1)::int AS cours`,
        [teacherId],
      );

      const today = await pool.query(
        `SELECT s.id_seance,
                to_char(s.heure_debut, 'HH24:MI') AS heure_debut,
                to_char(s.heure_fin, 'HH24:MI') AS heure_fin,
                s.salle, s.type,
                (s.appel_enregistre_le IS NOT NULL) AS appel_fait,
                m.id_module, m.intitule AS module,
                g.nom AS groupe
         FROM seance s
         JOIN affectation a ON a.id_affectation = s.id_affectation
         JOIN module m ON m.id_module = a.id_module
         JOIN groupe g ON g.id_groupe = a.id_groupe
         WHERE a.id_professeur = $1
           AND s.date_seance =
               (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Casablanca')::date
         ORDER BY s.heure_debut, g.nom`,
        [teacherId],
      );

      return { ...counts.rows[0], seances_aujourdhui: today.rows };
    },

    // Emploi du temps hebdomadaire du professeur, du lundi au samedi.
    // Seuls les créneaux de groupes réellement affectés au professeur sont
    // renvoyés (le groupe du créneau doit être celui de l'affectation).
    async getTimetable(teacherId) {
      const result = await pool.query(
        `SELECT et.id_emploi, et.jour,
                to_char(et.heure_debut, 'HH24:MI') AS heure_debut,
                to_char(et.heure_fin, 'HH24:MI') AS heure_fin,
                et.salle,
                m.id_module, m.code, m.intitule AS module,
                g.id_groupe, g.nom AS groupe
         FROM emploi_du_temps et
         JOIN affectation a ON a.id_affectation = et.id_affectation
         JOIN module m ON m.id_module = a.id_module
         JOIN groupe g ON g.id_groupe = et.id_groupe
         WHERE a.id_professeur = $1
           AND a.id_groupe = et.id_groupe
         ORDER BY CASE et.jour
                    WHEN 'lundi' THEN 1
                    WHEN 'mardi' THEN 2
                    WHEN 'mercredi' THEN 3
                    WHEN 'jeudi' THEN 4
                    WHEN 'vendredi' THEN 5
                    ELSE 6
                  END,
                  et.heure_debut, g.nom`,
        [teacherId],
      );

      return result.rows;
    },

    async getModules(teacherId) {
      const result = await pool.query(
        `SELECT DISTINCT
           m.id_module,
           m.code,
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

    // Notes du module limitées aux étudiants des groupes affectés au professeur.
    async getGrades(teacherId, moduleId) {
      const result = await pool.query(
        `SELECT n.id_note, n.id_etudiant,
                n.type_evaluation, n.valeur, n.publiee
         FROM note n
         JOIN etudiant e ON e.id_etudiant = n.id_etudiant
         WHERE n.id_module = $1
           AND EXISTS (
             SELECT 1 FROM affectation a
             WHERE a.id_module = n.id_module
               AND a.id_professeur = $2
               AND a.id_groupe = e.id_groupe
           )
         ORDER BY n.id_etudiant, n.type_evaluation`,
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

          // Effacement d'un brouillon (valeur null). Une note déjà publiée
          // ne peut pas être effacée.
          if (grade.value === null) {
            const removed = await client.query(
              `DELETE FROM note
               WHERE id_etudiant = $1
                 AND id_module = $2
                 AND type_evaluation = $3
                 AND publiee = FALSE`,
              [grade.studentId, moduleId, grade.type],
            );

            if (!removed.rowCount) {
              const published = await client.query(
                `SELECT 1 FROM note
                 WHERE id_etudiant = $1
                   AND id_module = $2
                   AND type_evaluation = $3`,
                [grade.studentId, moduleId, grade.type],
              );

              if (published.rowCount) throw new Error('GRADE_PUBLISHED');
            }

            continue;
          }

          // Mise à jour si la note existe déjà, sinon insertion
          // (évite les doublons quand le professeur enregistre deux fois).
          // Sauvegarder ne diffuse jamais : si la valeur change, la note
          // repasse en brouillon et doit être publiée à nouveau.
          const updated = await client.query(
            `UPDATE note
             SET valeur = $4,
                 publiee = (publiee AND valeur = $4)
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

    // Publie les brouillons du module (d'un seul type si `type` est donné)
    // pour les étudiants des groupes du professeur. Retourne le nombre de
    // notes nouvellement publiées.
    async publishGrades(teacherId, moduleId, type = null) {
      const { value } = await businessNotifications.commit(async (client) => {
        const assignment = await client.query(
          `SELECT 1 FROM affectation
           WHERE id_professeur = $1 AND id_module = $2
           LIMIT 1`,
          [teacherId, moduleId],
        );
        if (!assignment.rowCount) throw new Error('MODULE_NOT_ASSIGNED');
        const { rows } = await client.query(
          `UPDATE note n
           SET publiee = TRUE
           WHERE n.id_module = $2
             AND n.publiee = FALSE
             AND ($3::text IS NULL OR n.type_evaluation = $3)
             AND n.id_etudiant IN (
               SELECT e.id_etudiant
               FROM affectation a
               JOIN etudiant e ON e.id_groupe = a.id_groupe
               WHERE a.id_professeur = $1
                 AND a.id_module = $2
             )
           RETURNING (SELECT id_utilisateur FROM etudiant WHERE id_etudiant = n.id_etudiant)
             AS id_utilisateur`,
          [teacherId, moduleId, type],
        );
        return {
          value: rows.length,
          notification: rows.length === 0 ? null : {
            title: 'Notes publiées',
            message: 'De nouvelles notes sont disponibles dans votre espace étudiant.',
            audience: { userIds: rows.map((row) => row.id_utilisateur) },
          },
        };
      });
      return value;
    },

    // Séances du module pour les groupes du professeur. Date et heures sont
    // renvoyées en texte (AAAA-MM-JJ, HH:MM) : pas de décalage de fuseau.
    async getSessions(teacherId, moduleId) {
      const result = await pool.query(
        `SELECT s.id_seance,
                to_char(s.date_seance, 'YYYY-MM-DD') AS date_seance,
                to_char(s.heure_debut, 'HH24:MI') AS heure_debut,
                to_char(s.heure_fin, 'HH24:MI') AS heure_fin,
                s.salle, s.type,
                (s.appel_enregistre_le IS NOT NULL) AS appel_fait,
                g.id_groupe, g.nom AS groupe
         FROM seance s
         JOIN affectation a
           ON a.id_affectation = s.id_affectation
         JOIN groupe g ON g.id_groupe = a.id_groupe
         WHERE a.id_professeur = $1
           AND a.id_module = $2
         ORDER BY s.date_seance, s.heure_debut, g.nom`,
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
                (ab.id_etudiant IS NULL) AS "isPresent",
                COALESCE(ab.justifiee, FALSE) AS justifiee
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

        // Même une classe entièrement présente (aucune ligne `absence`)
        // compte comme « appel fait ».
        await client.query(
          `UPDATE seance
           SET appel_enregistre_le = CURRENT_TIMESTAMP
           WHERE id_seance = $1`,
          [sessionId],
        );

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
      const { value } = await businessNotifications.commit(async (client) => {
        const { rows: [course] } = await client.query(
          `INSERT INTO cours
            (id_affectation, titre, fichier_pdf, date_publication)
           SELECT id_affectation, $3, $4, CURRENT_TIMESTAMP
           FROM affectation
           WHERE id_affectation = $1 AND id_professeur = $2
           RETURNING *,
             (SELECT id_groupe FROM affectation WHERE id_affectation = $1) AS "notificationGroup"`,
          [assignmentId, teacherId, title, filePath],
        );
        if (!course) return { value: null };
        const { notificationGroup, ...publishedCourse } = course;
        return {
          value: publishedCourse,
          notification: {
            title: 'Nouveau support de cours',
            message: 'Un support de cours est disponible dans votre espace étudiant.',
            audience: { groupId: notificationGroup },
          },
        };
      });
      return value;
    },

    // Fichier PDF d'un cours, uniquement si le cours appartient au professeur.
    async getCourseFile(teacherId, courseId) {
      const result = await pool.query(
        `SELECT c.id_cours, c.fichier_pdf
         FROM cours c
         JOIN affectation a ON a.id_affectation = c.id_affectation
         WHERE c.id_cours = $1
           AND a.id_professeur = $2`,
        [courseId, teacherId],
      );

      return result.rows[0] ?? null;
    },

    // Fichier d'un cours, sans contrôle de propriétaire : réservé à la route
    // des liens signés, dont la signature prouve que les droits ont été vérifiés.
    async findCourseFile(courseId) {
      const result = await pool.query(
        `SELECT id_cours, fichier_pdf
         FROM cours
         WHERE id_cours = $1`,
        [courseId],
      );

      return result.rows[0] ?? null;
    },

    // Retourne le nom du fichier supprimé (à effacer du disque) ou null.
    async deleteCourse(teacherId, courseId) {
      const result = await pool.query(
        `DELETE FROM cours c
         USING affectation a
         WHERE c.id_affectation = a.id_affectation
           AND c.id_cours = $1
           AND a.id_professeur = $2
         RETURNING c.fichier_pdf`,
        [courseId, teacherId],
      );

      return result.rows[0]?.fichier_pdf ?? null;
    },

    // Notifications destinées au professeur connecté (colonne
    // `notification.id_utilisateur`) ; « lue » vient de `notification_lecture`.
    async getNotifications(userId) {
      const result = await pool.query(
        `SELECT n.id_notification, n.titre, n.message, n.date_envoi,
                (nl.id_notification IS NOT NULL) AS lue
         FROM notification n
         LEFT JOIN notification_lecture nl
           ON nl.id_notification = n.id_notification
          AND nl.id_utilisateur = $1
         WHERE n.id_utilisateur = $1
         ORDER BY n.date_envoi DESC, n.id_notification DESC`,
        [userId],
      );

      return result.rows;
    },

    // Marque une notification comme lue. Retourne false si elle n'existe pas
    // ou n'est pas destinée à cet utilisateur ; sans effet si déjà lue.
    async markNotificationRead(userId, notificationId) {
      const owned = await pool.query(
        `SELECT 1 FROM notification
         WHERE id_notification = $1 AND id_utilisateur = $2`,
        [notificationId, userId],
      );

      if (!owned.rowCount) return false;

      await pool.query(
        `INSERT INTO notification_lecture
           (id_notification, id_utilisateur, date_lecture)
         SELECT $1::int, $2::int, CURRENT_TIMESTAMP
         WHERE NOT EXISTS (
           SELECT 1 FROM notification_lecture
           WHERE id_notification = $1::int AND id_utilisateur = $2::int
         )`,
        [notificationId, userId],
      );

      return true;
    },

    // Tous les fichiers référencés (nettoyage des PDF orphelins).
    async listCourseFiles() {
      const result = await pool.query('SELECT fichier_pdf FROM cours');
      return result.rows.map((row) => row.fichier_pdf);
    },
  };
}
