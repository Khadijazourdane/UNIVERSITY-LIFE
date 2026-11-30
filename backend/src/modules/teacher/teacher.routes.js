import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { createTeacherController } from './teacher.controller.js';
import { createTeacherService } from './teacher.service.js';
import { uploadCoursePdf } from '../../middleware/course-upload.js';

export function createTeacherRouter({ authService, repository }) {
  const router = Router();
  const controller = createTeacherController(
    createTeacherService(repository),
  );

  router.use(authenticate(authService));
  router.use(authorize('professeur'));

  router.get('/modules', controller.modules);
  router.get('/modules/:moduleId/students', controller.students);

  router.get('/modules/:moduleId/grades', controller.grades);
  router.post('/modules/:moduleId/grades', controller.saveGrades);
  router.post('/modules/:moduleId/grades/publish', controller.publishGrades);

  router.get('/modules/:moduleId/sessions', controller.sessions);
  router.get('/sessions/:sessionId/attendance', controller.getAttendance);
  router.post('/sessions/:sessionId/attendance', controller.attendance);

  router.get('/modules/:moduleId/courses', controller.courses);
  router.post('/courses',uploadCoursePdf.single('file'),controller.publishCourse,);
  router.delete('/courses/:courseId', controller.deleteCourse);

  return router;
}