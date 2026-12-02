import { isBrowserRequest, readSessionCredential, SESSION_COOKIE } from '../modules/auth/auth.transport.js';
import { AuthError } from './error-handler.js';

export function protectSessionWrites(webOrigins) {
  if (webOrigins.some((origin) => typeof origin !== 'string' || !origin.startsWith('https://')
      || origin.includes('*') || URL.parse(origin)?.origin !== origin)) {
    throw new TypeError('Les origines Web Auth doivent être des origines HTTPS explicites.');
  }
  const allowedOrigins = new Set(webOrigins);

  return (request, _response, next) => {
    const transport = request.get('X-Session-Transport');
    if (transport !== 'cookie' && transport !== 'bearer') {
      throw new AuthError('INVALID_SESSION_TRANSPORT');
    }
    if (transport === 'cookie' && !allowedOrigins.has(request.get('Origin'))) {
      throw new AuthError('ORIGIN_FORBIDDEN');
    }
    if (transport === 'bearer' && isBrowserRequest(request)) {
      throw new AuthError('ORIGIN_FORBIDDEN');
    }

    const credential = readSessionCredential(request);
    if (credential && credential.transport !== transport) {
      throw new AuthError('INVALID_SESSION_TRANSPORT');
    }
    request.sessionTransport = transport;
    next();
  };
}

export function protectBusinessWrites(webOrigins) {
  const protectWrite = protectSessionWrites(webOrigins);
  return (request, response, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
    // Existing native callers sent only their Bearer on business writes.
    if (!isBrowserRequest(request) && request.get('X-Session-Transport') === undefined
        && request.cookies?.[SESSION_COOKIE] === undefined) {
      return next();
    }
    return protectWrite(request, response, next);
  };
}
