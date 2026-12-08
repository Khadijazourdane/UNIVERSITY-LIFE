import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import { protectBusinessWrites } from './middleware/csrf-protection.js';
import { errorHandler } from './middleware/error-handler.js';
import { notFound } from './middleware/not-found.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { sessionCookies } from './modules/auth/auth.transport.js';
import { createStudentRouter } from './modules/student/student.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { createTeacherRouter } from './modules/teacher/teacher.routes.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';
import { createFileLinks } from './modules/files/file-links.js';
import { createFilesRouter } from './modules/files/files.routes.js';
import { createAdminAttestationsRouter } from './modules/admin/admin-attestations.routes.js';

export function createApp({
  corsOrigins = [],
  webOrigins = [],
  authService,
  teacherRepository,
  adminRepository,
  adminAttestationsRepository,
  studentRepository,
  trustProxyIp,
  fileLinks = createFileLinks(),
} = {}) {
  const app = express();

  if (trustProxyIp) {
    app.set('trust proxy', trustProxyIp);
  }

  app.locals.authService = authService;

  app.use(helmet());
  const parseJson = express.json({ limit: '100kb' });
  const publicCors = cors({ origin: corsOrigins });
  const sessionCors = cors({
    origin: webOrigins,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-Session-Transport'],
  });
  const businessWrite = protectBusinessWrites(webOrigins);
  const sessionMiddleware = [
    sessionCors,
    (_request, response, next) => {
      response.set('Cache-Control', 'no-store');
      next();
    },
    sessionCookies,
    businessWrite,
    parseJson,
  ];

  app.use('/api/auth', createAuthRouter({ authService, webOrigins }));
  app.use('/api/teacher', sessionMiddleware, createTeacherRouter({
    authService,
    repository: teacherRepository,
    fileLinks,
  }));
  app.use('/api/admin/attestations', sessionMiddleware, createAdminAttestationsRouter({
    authService,
    repository: adminAttestationsRepository,
  }));
  app.use('/api/admin', sessionMiddleware, createAdminRouter({
    authService,
    repository: adminRepository,
  }));

  // Téléchargement par lien signé (le lien est demandé via une route authentifiée).
  if (teacherRepository) {
    app.use('/api/files', createFilesRouter({
      repository: teacherRepository,
      links: fileLinks,
    }));
  }

  app.use('/api/student', sessionMiddleware, createStudentRouter({
    authService,
    repository: studentRepository,
  }));

  if (corsOrigins.length > 0) app.use(publicCors);
  app.use(parseJson);

  // Les PDF de cours ne sont plus servis en statique : le téléchargement
  // passe par des routes authentifiées qui vérifient les droits.

  app.use(healthRouter);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}