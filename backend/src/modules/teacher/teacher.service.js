export function createTeacherService(repository) {
  async function requireTeacher(userId) {
    const teacherId = await repository.findTeacherId(userId);

    if (!teacherId) {
      const error = new Error('PROFESSOR_NOT_FOUND');
      error.status = 404;
      throw error;
    }

    return teacherId;
  }

  function validId(value) {
    return Number.isSafeInteger(Number(value)) && Number(value) > 0;
  }

  return {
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

      for (const grade of grades) {
        if (
          !validId(grade.studentId) ||
          !['ds', 'tp', 'examen'].includes(grade.type) ||
          typeof grade.value !== 'number' ||
          !Number.isFinite(grade.value) ||
          grade.value < 0 ||
          grade.value > 20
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
        async publishGrades(userId, moduleId) {
      if (!validId(moduleId)) throw new Error('INVALID_MODULE_ID');

      const published = await repository.publishGrades(
        await requireTeacher(userId),
        Number(moduleId),
      );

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

    async deleteCourse(userId, courseId) {
      if (!validId(courseId)) throw new Error('INVALID_COURSE_ID');

      const deleted = await repository.deleteCourse(
        await requireTeacher(userId),
        Number(courseId),
      );

      if (!deleted) throw new Error('COURSE_NOT_FOUND');
    },
  };
}