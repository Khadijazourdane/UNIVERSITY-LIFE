import { assertAuthHttps, readSessionCredential } from '../modules/auth/auth.transport.js';
import { AuthError } from './error-handler.js';

export function authenticate(authService) {
  return async (request, _response, next) => {
    assertAuthHttps(request);
    if (!authService) throw new AuthError('AUTH_UNAVAILABLE');
    const credential = readSessionCredential(request);
    request.auth = await authService.me(credential?.token);
    next();
  };
}
