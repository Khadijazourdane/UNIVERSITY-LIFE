import cors from 'cors';
import express from 'express';

import { createAuthRateLimits } from '../../middleware/auth-rate-limit.js';
import { authenticate } from '../../middleware/authenticate.js';
import { protectSessionWrites } from '../../middleware/csrf-protection.js';
import { AuthError, authErrorHandler } from '../../middleware/error-handler.js';
import { createAuthController } from './auth.controller.js';
import { assertAuthHttps, clearSessionCookie, sessionCookies } from './auth.transport.js';

function requireJson(request, _response, next) {
  const type = request.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
  if (type !== 'application/json') {
    throw new AuthError('UNSUPPORTED_MEDIA_TYPE');
  }
  next();
}

export function createAuthRouter({ authService, recoveryService, pushRepository, webOrigins = [], rateLimits } = {}) {
  const router = express.Router();
  const controller = createAuthController(authService, pushRepository);
  const requireSession = authenticate(authService, { allowRequiredPasswordChange: true });
  const protectWrite = protectSessionWrites(webOrigins);
  const limit = createAuthRateLimits(rateLimits);
  const parseJson = express.json({ limit: '100kb' });

  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.use(cors({
    origin: webOrigins,
    credentials: true,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'X-Session-Transport'],
    exposedHeaders: ['Retry-After', 'ETag'],
  }));
  function requireAvailableOverHttps(request, _response, next) {
    if (!authService) throw new AuthError('AUTH_UNAVAILABLE');
    assertAuthHttps(request);
    next();
  }
  router.use(sessionCookies);

  router.post('/login', requireAvailableOverHttps, protectWrite, limit.loginByIp, requireJson, parseJson, limit.loginByIdentity, controller.login);
  router.get('/me', requireAvailableOverHttps, requireSession, controller.me);
  router.post('/change-password', requireAvailableOverHttps, protectWrite, requireSession, limit.changePassword, requireJson, parseJson, controller.changePassword);
  router.post('/logout', requireAvailableOverHttps, protectWrite, parseJson, controller.logout);
  function requireRecovery(request, _response, next) {
    assertAuthHttps(request);
    if (!recoveryService) throw new AuthError('RECOVERY_UNAVAILABLE');
    next();
  }
  router.post('/password-recovery/request', requireRecovery, protectWrite, limit.recoveryByIp,
    requireJson, parseJson, limit.recoveryByIdentity, (request, response) => {
      recoveryService.request(request.body);
      return response.status(202).json({
        message: 'Si cette adresse est associée à un compte, un lien de récupération sera envoyé.',
      });
    });
  router.post('/password-recovery/reset', requireRecovery, protectWrite, limit.recoveryResetByIp,
    requireJson, parseJson, async (request, response) => {
      await recoveryService.reset(request.body);
      if (request.sessionTransport === 'cookie') clearSessionCookie(response);
      return response.status(204).end();
    });
  router.use(authErrorHandler);
  return router;
}
