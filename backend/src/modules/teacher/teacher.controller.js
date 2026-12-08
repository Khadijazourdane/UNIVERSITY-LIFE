import {
  hasPdfSignature,
  removeCourseFile,
  resolveCourseFile,
  storedCourseName,
} from './course-files.js';

export function createTeacherController(service, courseStorage) {
  return {
    async profile(req, res) {
      res.json(await service.getProfile(req.auth.user.id_utilisateur));
    },

    async dashboard(req, res) {
      res.json(await service.getDashboard(req.auth.user.id_utilisateur));
    },

    async timetable(req, res) {
      res.json(await service.getTimetable(req.auth.user.id_utilisateur));
    },

    async modules(req, res) {
      res.json(
        await service.getModules(req.auth.user.id_utilisateur),
      );
    },

    async students(req, res) {
      res.json(
        await service.getStudents(
          req.auth.user.id_utilisateur,
          req.params.moduleId,
        ),
      );
    },

    async grades(req, res) {
      res.json(
        await service.getGrades(
          req.auth.user.id_utilisateur,
          req.params.moduleId,
        ),
      );
    },

    async saveGrades(req, res) {
      await service.saveGrades(
        req.auth.user.id_utilisateur,
        req.params.moduleId,
        req.body?.grades,
      );

      res.status(200).json({
        message: 'Notes enregistrées.',
      });
    },

    async publishGrades(req, res) {
      const { published } = await service.publishGrades(
        req.auth.user.id_utilisateur,
        req.params.moduleId,
        req.body?.type,
      );

      res.status(200).json({
        message: 'Notes publiées.',
        published,
      });
    },

    async sessions(req, res) {
      res.json(
        await service.getSessions(
          req.auth.user.id_utilisateur,
          req.params.moduleId,
        ),
      );
    },

    async getAttendance(req, res) {
      res.json(
        await service.getAttendance(
          req.auth.user.id_utilisateur,
          req.params.sessionId,
        ),
      );
    },

    async attendance(req, res) {
      await service.saveAttendance(
        req.auth.user.id_utilisateur,
        req.params.sessionId,
        req.body?.records,
      );

      res.status(200).json({
        message: 'Présences enregistrées.',
      });
    },

    async courses(req, res) {
      res.json(
        await service.getCourses(
          req.auth.user.id_utilisateur,
          req.params.moduleId,
        ),
      );
    },

    async publishCourse(req, res, next) {
      const file = req.file;
      let uploaded = false;
      let persisted = false;

      try {
        if (!file) {
          return res.status(400).json({
            message: 'Veuillez sélectionner un fichier PDF.',
          });
        }

        if (!(await hasPdfSignature(file.path))) {
          throw new Error('PDF_ONLY');
        }
        if (courseStorage) {
          await courseStorage.store(file);
          uploaded = true;
        }

        // On ne stocke que le nom du fichier : le dossier est fixé par le serveur.
        const course = await service.publishCourse(
          req.auth.user.id_utilisateur,
          req.body?.assignmentId,
          req.body?.title,
          file.filename,
        );

        persisted = true;
        res.status(201).json(course);
      } catch (error) {
        // Aucun PDF orphelin si la validation ou l'insertion échoue.
        if (file && !persisted && !courseStorage) await removeCourseFile(file.filename).catch(() => {});
        if (uploaded && !persisted) await courseStorage.remove(file.filename).catch(() => {});
        next(error);
      } finally {
        if (file && courseStorage) await removeCourseFile(file.filename).catch(() => {});
      }
    },

    // Téléchargement protégé : seul le professeur propriétaire du cours.
    async downloadCourse(req, res) {
      const course = await service.getCourseFile(
        req.auth.user.id_utilisateur,
        req.params.courseId,
      );
      const filePath = resolveCourseFile(course.fichier_pdf);
      if (!filePath) throw new Error('COURSE_NOT_FOUND');

      res.type('application/pdf');
      res.set('Content-Disposition', `inline; filename="cours-${course.id_cours}.pdf"`);
      if (courseStorage) return courseStorage.view(req, res, storedCourseName(course.fichier_pdf));
      await new Promise((resolve, reject) => {
        res.sendFile(filePath, (error) => {
          if (!error) return resolve();
          reject(error.code === 'ENOENT' || error.status === 404
            ? new Error('COURSE_NOT_FOUND')
            : error);
        });
      });
    },

    // Renvoie une URL absolue signée (valable quelques secondes).
    async courseFileLink(req, res) {
      const link = await service.createCourseFileLink(
        req.auth.user.id_utilisateur,
        req.params.courseId,
      );

      res.json({
        url: `${req.protocol}://${req.get('host')}${link.path}`,
        expiresInSeconds: link.expiresInSeconds,
      });
    },

    async deleteCourse(req, res) {
      const file = await service.deleteCourse(
        req.auth.user.id_utilisateur,
        req.params.courseId,
      );

      // La ligne est supprimée : un échec disque ne doit pas faire échouer la requête
      // (le script de nettoyage rattrapera le fichier).
      if (courseStorage) await courseStorage.remove(storedCourseName(file)).catch(() => {});
      else await removeCourseFile(file).catch(() => {});

      res.status(204).end();
    },

    async notifications(req, res) {
      res.json(await service.getNotifications(req.auth.user.id_utilisateur));
    },

    async readNotification(req, res) {
      await service.markNotificationRead(
        req.auth.user.id_utilisateur,
        req.params.notificationId,
      );

      res.status(204).end();
    },
  };
}
