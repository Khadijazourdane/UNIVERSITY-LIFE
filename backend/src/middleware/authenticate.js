import { assertAuthHttps, readSessionCredential } from '../modules/auth/auth.transport.js';
import { AuthError } from './error-handler.js';

export function authenticate(authService, { allowRequiredPasswordChange = false } = {}) {
  return async (request, _response, next) => {
    assertAuthHttps(request);
    if (!authService) throw new AuthError('AUTH_UNAVAILABLE');
    const credential = readSessionCredential(request);
    request.auth = await authService.me(credential?.token);
    if (request.auth.passwordChangeRequired === true && !allowRequiredPasswordChange) {
      throw new AuthError('PASSWORD_CHANGE_REQUIRED');
    }
    next();
  };
}
