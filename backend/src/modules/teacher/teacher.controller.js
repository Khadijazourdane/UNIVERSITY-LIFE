export function createTeacherController(service) {
  return {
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
        req.body.grades,
      );

      res.status(200).json({
        message: 'Notes enregistrées.',
      });
    },
        async publishGrades(req, res) {
      const { published } = await service.publishGrades(
        req.auth.user.id_utilisateur,
        req.params.moduleId,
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
        req.body.records,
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
      try {
        if (!req.file) {
          return res.status(400).json({
            message: 'Veuillez sélectionner un fichier PDF.',
          });
        }

        const filePath = `uploads/courses/${req.file.filename}`;

        const course = await service.publishCourse(
          req.auth.user.id_utilisateur,
          req.body.assignmentId,
          req.body.title,
          filePath,
        );

        res.status(201).json(course);
      } catch (error) {
        next(error);
      }
    },

    async deleteCourse(req, res) {
      await service.deleteCourse(
        req.auth.user.id_utilisateur,
        req.params.courseId,
      );

      res.status(204).end();
    },
  };
}