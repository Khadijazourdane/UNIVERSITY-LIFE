import cors from 'cors';
import express from 'express';

import { authenticate } from '../../middleware/authenticate.js';
import { protectSessionWrites } from '../../middleware/csrf-protection.js';
import { AuthError, authErrorHandler } from '../../middleware/error-handler.js';
import { readSessionCredential, sessionCookies } from '../auth/auth.transport.js';

export function requireActivePushSession(authService, token) {
  return () => {
    if (!authService.isSessionActive(token)) throw new AuthError('SESSION_INVALID');
  };
}

export function readInstallationId(value) {
  if (typeof value !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)) {
    throw new AuthError('INVALID_REQUEST');
  }
  return value.toLowerCase();
}

export function readPushRevision(value) {
  if (typeof value !== 'string' || !/^"[A-Za-z0-9_-]{43}"$/.test(value)) throw new AuthError('INVALID_REQUEST');
  return value;
}

export function createPushRouter({ authService, repository, webOrigins }) {
  const router = express.Router();
  const path = '/installations/:installationId';
  const protectWrite = protectSessionWrites(webOrigins);
  router.use(cors({
    origin: webOrigins, credentials: true, methods: ['GET', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-Session-Transport', 'If-Match'],
    exposedHeaders: ['ETag'],
  }));
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.use(sessionCookies, authenticate(authService));

  async function run(operation) {
    if (!repository) throw new AuthError('PUSH_UNAVAILABLE');
    try {
      return await operation();
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError('PUSH_UNAVAILABLE');
    }
  }

  function sendInstallation(response, { revision, ...installation }) {
    return response.set('ETag', revision).json(installation);
  }

  router.get(path, async (request, response) => {
    const id = readInstallationId(request.params.installationId);
    const installation = await run(() => repository.find(request.auth.user.id_utilisateur, id));
    if (!installation) throw new AuthError('PUSH_INSTALLATION_NOT_FOUND');
    return sendInstallation(response, installation);
  });

  router.put(path, protectWrite, express.json({ limit: '8kb' }), async (request, response) => {
    const id = readInstallationId(request.params.installationId);
    if (!request.is('application/json')) throw new AuthError('UNSUPPORTED_MEDIA_TYPE');
    const { platform, fcmToken } = request.body ?? {};
    if (Object.keys(request.body ?? {}).length !== 2 || !['android', 'web'].includes(platform)
        || typeof fcmToken !== 'string' || !/^[A-Za-z0-9_:.-]{1,4096}$/.test(fcmToken)) {
      throw new AuthError('INVALID_REQUEST');
    }
    const ifMatch = request.get('If-Match');
    const installation = await run(() => repository.register({
      userId: request.auth.user.id_utilisateur, installationId: id, platform, fcmToken,
      expectedRevision: ifMatch === undefined ? undefined : readPushRevision(ifMatch),
      ensureActive: requireActivePushSession(authService, readSessionCredential(request)?.token),
    }));
    return sendInstallation(response, installation);
  });

  router.delete(path, protectWrite, async (request, response) => {
    const id = readInstallationId(request.params.installationId);
    await run(() => repository.deactivate(request.auth.user.id_utilisateur, id));
    return response.status(204).end();
  });

  router.use(authErrorHandler);
  return router;
}
