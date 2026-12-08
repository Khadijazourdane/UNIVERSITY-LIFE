import { clearSessionCookie, readSessionCredential, setSessionCookie } from './auth.transport.js';
import { AuthError } from '../../middleware/error-handler.js';
import { readInstallationId, readPushRevision, requireActivePushSession } from '../push/push.routes.js';

function sessionPayload({ user, expiresAt, passwordChangeRequired }) {
  return {
    user,
    expiresAt: new Date(expiresAt).toISOString(),
    ...(passwordChangeRequired === true ? { passwordChangeRequired: true } : {}),
  };
}

async function tryPush(operation) {
  try {
    return await operation();
  } catch {
    // Push can fail independently of login and logout. Never log credentials.
    return null;
  }
}

export function createAuthController(authService, pushRepository) {
  return {
    async login(request, response) {
      const previousToken = readSessionCredential(request)?.token;
      let credentials = request.body;
      let handoff;
      if (credentials && Object.hasOwn(credentials, 'pushInstallation')) {
        const { pushInstallation, ...fields } = credentials;
        if (!pushInstallation || Object.keys(pushInstallation).length !== 2) throw new AuthError('INVALID_REQUEST');
        handoff = {
          installationId: readInstallationId(pushInstallation.installationId),
          expectedRevision: readPushRevision(pushInstallation.revision),
        };
        credentials = fields;
      }
      const authenticated = await authService.login(credentials, previousToken);
      const { expiresAt, token } = authenticated;
      const session = sessionPayload(authenticated);
      if (handoff && pushRepository && !authenticated.passwordChangeRequired) {
        const revision = await tryPush(() => pushRepository.transferAtLogin({
          ...handoff, userId: authenticated.user.id_utilisateur,
          ensureActive: requireActivePushSession(authService, token),
        }));
        if (revision) session.pushInstallationRevision = revision;
      }
      if (request.sessionTransport === 'cookie') {
        setSessionCookie(response, token, expiresAt);
        return response.status(200).json(session);
      }
      return response.status(200).json({ ...session, accessToken: token });
    },

    me(request, response) {
      return response.status(200).json(sessionPayload(request.auth));
    },

    async changePassword(request, response) {
      await authService.changePassword(readSessionCredential(request)?.token, request.body);
      if (request.sessionTransport === 'cookie') {
        clearSessionCookie(response);
      }
      return response.status(204).end();
    },

    async logout(request, response) {
      const token = readSessionCredential(request)?.token;
      let installationId;
      if (request.body && Object.keys(request.body).length > 0) {
        if (Object.keys(request.body).length !== 1) throw new AuthError('INVALID_REQUEST');
        installationId = readInstallationId(request.body.installationId);
      }
      const auth = token && installationId && pushRepository
        ? await tryPush(() => authService.me(token))
        : null;
      authService.logout(token);
      if (auth) {
        const revision = await tryPush(() => pushRepository.deactivate(auth.user.id_utilisateur, installationId));
        if (revision) response.set('ETag', revision);
      }
      if (request.sessionTransport === 'cookie') {
        clearSessionCookie(response);
      }
      return response.status(204).end();
    },
  };
}
