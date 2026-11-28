import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import { errorHandler } from './middleware/error-handler.js';
import { notFound } from './middleware/not-found.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { studentRouter } from './modules/student/student.routes.js';
import { healthRouter } from './routes/health.routes.js';

export function createApp({ corsOrigins = [], webOrigins = [], authService, trustProxyIp } = {}) {
  const app = express();
  if (trustProxyIp) app.set('trust proxy', trustProxyIp);
  app.locals.authService = authService;
  app.use(helmet());
  app.use('/api/auth', createAuthRouter({ authService, webOrigins }));
  if (corsOrigins.length > 0) {
    app.use(cors({ origin: corsOrigins }));
  }
  app.use(express.json({ limit: '100kb' }));
  app.use(healthRouter);
  app.use('/api/student', studentRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
