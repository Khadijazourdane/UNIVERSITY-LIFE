import { Router } from 'express';

import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { uploadDirectory } from '../../middleware/course-upload.js';

const courseFileName = /^[a-z0-9_-]+\.pdf$/i;

function coursePdfNotFound(response) {
  return response.status(404).json({
    error: { code: 'STUDENT_COURSE_NOT_FOUND', message: 'Support de cours introuvable.' },
  });
}

function coursesUnavailable(response) {
  return response.status(503).json({
    error: {
      code: 'STUDENT_COURSES_UNAVAILABLE',
      message: 'Les supports de cours sont temporairement indisponibles.',
    },
  });
}

const attestationTypes = new Set([
  'Attestation de scolarité',
  'Attestation de réussite',
]);

function attestationsUnavailable(response) {
  return response.status(503).json({
    error: {
      code: 'STUDENT_ATTESTATIONS_UNAVAILABLE',
      message: 'Les attestations sont temporairement indisponibles.',
    },
  });
}

export function createStudentRouter({ authService, repository, courseStorage }) {
  const studentRouter = Router();

  studentRouter.use(authenticate(authService));
  studentRouter.use(authorize('etudiant'));

  studentRouter.get('/courses', async (request, response) => {
    if (!repository) return coursesUnavailable(response);
    const courses = await repository.getCourses(request.auth.user.id_utilisateur);
    return response.json(courses.map(({ id, title, module }) => ({
      title,
      module,
      pdfPath: `/api/student/courses/${id}/pdf`,
    })));
  });

  studentRouter.get('/courses/:id/pdf', async (request, response, next) => {
    if (!repository) return coursesUnavailable(response);
    const rawId = request.params.id;
    const courseId = Number(rawId);
    if (!/^[1-9]\d*$/.test(rawId) || courseId > 2147483647) {
      return coursePdfNotFound(response);
    }
    const filePath = await repository.getCoursePdf(request.auth.user.id_utilisateur, courseId);
    const fileName = typeof filePath === 'string' ? filePath.replace(/^uploads\/courses\//, '') : '';
    if (!courseFileName.test(fileName)) {
      return coursePdfNotFound(response);
    }
    if (courseStorage) {
      try {
        return await courseStorage.view(request, response, fileName);
      } catch (error) {
        if (error.message === 'COURSE_NOT_FOUND') return coursePdfNotFound(response);
        throw error;
      }
    }
    return response.sendFile(fileName, { root: uploadDirectory, cacheControl: false }, (error) => {
      if (!error) return;
      if (!response.headersSent && error.status === 404) {
        return coursePdfNotFound(response);
      }
      return next(error);
    });
  });

  studentRouter.get('/grades', async (request, response) => {
    if (!repository) {
      return response.status(503).json({
        error: {
          code: 'STUDENT_GRADES_UNAVAILABLE',
          message: 'Les notes sont temporairement indisponibles.',
        },
      });
    }
    const grades = await repository.getPublishedGrades(request.auth.user.id_utilisateur);
    return response.json(grades);
  });

  studentRouter.get('/absences', async (request, response) => {
    if (!repository) {
      return response.status(503).json({
        error: {
          code: 'STUDENT_ABSENCES_UNAVAILABLE',
          message: 'Les absences sont temporairement indisponibles.',
        },
      });
    }
    const absences = await repository.getAbsences(request.auth.user.id_utilisateur);
    return response.json(absences);
  });

  studentRouter.get('/timetable', async (request, response) => {
    if (!repository) {
      return response.status(503).json({
        error: {
          code: 'STUDENT_TIMETABLE_UNAVAILABLE',
          message: 'L’emploi du temps est temporairement indisponible.',
        },
      });
    }
    const timetable = await repository.getTimetable(request.auth.user.id_utilisateur);
    return response.json(timetable);
  });

  studentRouter.get('/notifications', async (request, response) => {
    if (!repository) {
      return response.status(503).json({
        error: {
          code: 'STUDENT_NOTIFICATIONS_UNAVAILABLE',
          message: 'Les notifications sont temporairement indisponibles.',
        },
      });
    }
    const notifications = await repository.getNotifications(request.auth.user.id_utilisateur);
    return response.json(notifications);
  });

  studentRouter.get('/attestations', async (request, response) => {
    if (!repository) return attestationsUnavailable(response);
    const attestations = await repository.getAttestations(request.auth.user.id_utilisateur);
    return response.json(attestations);
  });

  studentRouter.get('/attestations/:id/pdf', async (request, response) => {
    if (!repository) return attestationsUnavailable(response);
    const rawId = request.params.id;
    const id = Number(rawId);
    const pdf = /^[1-9]\d*$/.test(rawId) && id <= 2147483647
      ? await repository.getAttestationPdf(request.auth.user.id_utilisateur, id)
      : null;
    if (!pdf) {
      return response.status(404).json({
        error: { code: 'STUDENT_ATTESTATION_NOT_FOUND', message: 'Attestation PDF introuvable.' },
      });
    }
    response.attachment(`attestation-${id}.pdf`);
    return response.send(pdf);
  });

  studentRouter.post('/attestations', async (request, response) => {
    const type = request.body?.type;

    if (!attestationTypes.has(type)) {
      return response.status(400).json({
        error: 'Type d’attestation invalide.',
      });
    }

    if (!repository) return attestationsUnavailable(response);
    const attestation = await repository.createAttestation(
      request.auth.user.id_utilisateur, type,
    );
    if (!attestation) {
      return response.status(404).json({
        error: { code: 'STUDENT_PROFILE_NOT_FOUND', message: 'Profil étudiant introuvable.' },
      });
    }
    return response.status(201).json(attestation);
  });

  return studentRouter;
}
