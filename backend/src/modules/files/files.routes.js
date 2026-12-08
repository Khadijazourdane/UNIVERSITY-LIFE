import { Router } from 'express';

import { resolveCourseFile, storedCourseName } from '../teacher/course-files.js';

// Route PUBLIQUE protégée par la signature du lien : le contrôle des droits
// a eu lieu quand le lien a été demandé.
export function createFilesRouter({ repository, links, courseStorage }) {
  const router = Router();

  router.get('/courses/:courseId', async (req, res) => {
    const courseId = Number(req.params.courseId);

    if (
      !Number.isSafeInteger(courseId) ||
      courseId <= 0 ||
      !links.verify(courseId, req.query.exp, req.query.sig)
    ) {
      throw new Error('FILE_LINK_INVALID');
    }

    const course = await repository.findCourseFile(courseId);
    const filePath = course && resolveCourseFile(course.fichier_pdf);
    if (!filePath) throw new Error('COURSE_NOT_FOUND');

    res.set('Cache-Control', 'private, no-store');
    res.type('application/pdf');
    res.set('Content-Disposition', `inline; filename="cours-${courseId}.pdf"`);
    if (courseStorage) return courseStorage.view(req, res, storedCourseName(course.fichier_pdf));

    await new Promise((resolve, reject) => {
      res.sendFile(filePath, (error) => {
        if (!error) return resolve();
        reject(error.code === 'ENOENT' || error.status === 404
          ? new Error('COURSE_NOT_FOUND')
          : error);
      });
    });
  });

  return router;
}
