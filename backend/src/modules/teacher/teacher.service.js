const GRADE_TYPES = ['ds', 'tp', 'examen'];

export function createTeacherService(repository, { fileLinks } = {}) {
  function professorNotFound() {
    const error = new Error('PROFESSOR_NOT_FOUND');
    error.status = 404;
    return error;
  }

  async function requireTeacher(userId) {
    const teacherId = await repository.findTeacherId(userId);

    if (!teacherId) throw professorNotFound();

    return teacherId;
  }

  function validId(value) {
    return Number.isSafeInteger(Number(value)) && Number(value) > 0;
  }

  return {
    async getProfile(userId) {
      const profile = await repository.getProfile(
        await requireTeacher(userId),
      );

      if (!profile) throw professorNotFound();

      return profile;
    },

    async getDashboard(userId) {
      return repository.getDashboard(await requireTeacher(userId));
    },

    async getTimetable(userId) {
      return repository.getTimetable(await requireTeacher(userId));
    },

    async getModules(userId) {
      return repository.getModules(await requireTeacher(userId));
    },

    async getStudents(userId, moduleId) {
      if (!validId(moduleId)) throw new Error('INVALID_MODULE_ID');

      return repository.getStudents(
        await requireTeacher(userId),
        Number(moduleId),
      );
    },

    async getGrades(userId, moduleId) {
      if (!validId(moduleId)) throw new Error('INVALID_MODULE_ID');

      return repository.getGrades(
        await requireTeacher(userId),
        Number(moduleId),
      );
    },

    async saveGrades(userId, moduleId, grades) {
      if (!validId(moduleId) || !Array.isArray(grades) || !grades.length) {
        throw new Error('INVALID_GRADES');
      }

      // `value: null` demande l'effacement d'un brouillon.
      for (const grade of grades) {
        const validValue =
          grade.value === null ||
          (typeof grade.value === 'number' &&
            Number.isFinite(grade.value) &&
            grade.value >= 0 &&
            grade.value <= 20);

        if (
          !validId(grade.studentId) ||
          !GRADE_TYPES.includes(grade.type) ||
          !validValue
        ) {
          throw new Error('INVALID_GRADE');
        }
      }

      return repository.saveGrades(
        await requireTeacher(userId),
        Number(moduleId),
        grades,
      );
    },

    // `type` (ds, tp, examen) est facultatif : absent, tout le module est publié.
    async publishGrades(userId, moduleId, type) {
      if (!validId(moduleId)) throw new Error('INVALID_MODULE_ID');
      if (type !== undefined && !GRADE_TYPES.includes(type)) {
        throw new Error('INVALID_GRADE');
      }

      const teacherId = await requireTeacher(userId);
      const published = type === undefined
        ? await repository.publishGrades(teacherId, Number(moduleId))
        : await repository.publishGrades(teacherId, Number(moduleId), type);

      if (!published) throw new Error('NO_GRADES_TO_PUBLISH');

      return { published };
    },

    async getSessions(userId, moduleId) {
      if (!validId(moduleId)) throw new Error('INVALID_MODULE_ID');

      return repository.getSessions(
        await requireTeacher(userId),
        Number(moduleId),
      );
    },

    async getAttendance(userId, sessionId) {
      if (!validId(sessionId)) throw new Error('INVALID_SESSION_ID');

      return repository.getAttendance(
        await requireTeacher(userId),
        Number(sessionId),
      );
    },

    async saveAttendance(userId, sessionId, records) {
      if (!validId(sessionId) || !Array.isArray(records)) {
        throw new Error('INVALID_ATTENDANCE');
      }

      for (const record of records) {
        if (
          !validId(record.studentId) ||
          typeof record.isPresent !== 'boolean'
        ) {
          throw new Error('INVALID_ATTENDANCE');
        }
      }

      return repository.saveAttendance(
        await requireTeacher(userId),
        Number(sessionId),
        records,
      );
    },

    async getCourses(userId, moduleId) {
      if (!validId(moduleId)) throw new Error('INVALID_MODULE_ID');

      return repository.getCourses(
        await requireTeacher(userId),
        Number(moduleId),
      );
    },

    async publishCourse(userId, assignmentId, title, filePath) {
      if (
        !validId(assignmentId) ||
        typeof title !== 'string' ||
        !title.trim() ||
        typeof filePath !== 'string' ||
        !filePath.trim()
      ) {
        throw new Error('INVALID_COURSE');
      }

      const result = await repository.publishCourse(
        await requireTeacher(userId),
        Number(assignmentId),
        title.trim(),
        filePath,
      );

      if (!result) throw new Error('ASSIGNMENT_NOT_FOUND');

      return result;
    },

    async getCourseFile(userId, courseId) {
      if (!validId(courseId)) throw new Error('INVALID_COURSE_ID');

      const course = await repository.getCourseFile(
        await requireTeacher(userId),
        Number(courseId),
      );

      if (!course) throw new Error('COURSE_NOT_FOUND');

      return course;
    },

    // Lien signé de courte durée pour ouvrir le PDF dans un navigateur ou une
    // application externe. Les droits sont vérifiés ici, une seule fois.
    async createCourseFileLink(userId, courseId) {
      if (!validId(courseId)) throw new Error('INVALID_COURSE_ID');

      const course = await repository.getCourseFile(
        await requireTeacher(userId),
        Number(courseId),
      );

      if (!course) throw new Error('COURSE_NOT_FOUND');

      return fileLinks.create(course.id_cours);
    },

    // Retourne le nom du fichier PDF dont la ligne vient d'être supprimée.
    async deleteCourse(userId, courseId) {
      if (!validId(courseId)) throw new Error('INVALID_COURSE_ID');

      const file = await repository.deleteCourse(
        await requireTeacher(userId),
        Number(courseId),
      );

      if (!file) throw new Error('COURSE_NOT_FOUND');

      return file;
    },

    async getNotifications(userId) {
      await requireTeacher(userId);

      return repository.getNotifications(userId);
    },

    async markNotificationRead(userId, notificationId) {
      if (!validId(notificationId)) throw new Error('INVALID_NOTIFICATION_ID');

      await requireTeacher(userId);

      const found = await repository.markNotificationRead(
        userId,
        Number(notificationId),
      );

      if (!found) throw new Error('NOTIFICATION_NOT_FOUND');
    },
  };
}