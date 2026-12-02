
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import path from 'node:path';

import { errorHandler } from './middleware/error-handler.js';
import { notFound } from './middleware/not-found.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { studentRouter } from './modules/student/student.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { createTeacherRouter } from './modules/teacher/teacher.routes.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';

export function createApp({
  corsOrigins = [],
  webOrigins = [],
  authService,
  teacherRepository,
  adminRepository,
  trustProxyIp,
} = {}) {
  const app = express();

  if (trustProxyIp) {
    app.set('trust proxy', trustProxyIp);
  }

  app.locals.authService = authService;

  app.use(helmet());

  if (corsOrigins.length > 0) {
    app.use(cors({ origin: corsOrigins }));
  }

  app.use(express.json({ limit: '100kb' }));

  // Accès aux fichiers PDF uploadés.
  // Attention : cette route rend les fichiers accessibles
  // sans authentification. À remplacer par un téléchargement protégé
  // si les documents sont réservés aux utilisateurs connectés.
  app.use(
    '/uploads',
    express.static(path.resolve('uploads')),
  );

  app.use(
    '/api/auth',
    createAuthRouter({ authService, webOrigins }),
  );

  app.use(
    '/api/teacher',
    createTeacherRouter({
      authService,
      repository: teacherRepository,
    }),
  );

  app.use(
    '/api/admin',
    createAdminRouter({
      authService,
      repository: adminRepository,
    }),
  );

  app.use(healthRouter);
  app.use('/api/student', studentRouter);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
