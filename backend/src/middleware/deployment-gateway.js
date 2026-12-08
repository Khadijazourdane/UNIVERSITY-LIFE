import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

export function deploymentGateway({ token, origin }) {
  const expected = Buffer.from(token, 'hex');
  const host = new URL(origin).host;
  return (request, response, next) => {
    if (request.path === '/health' && ['GET', 'HEAD'].includes(request.method)) return next();
    const supplied = request.get('X-UL-Gateway') ?? '';
    const clientIp = request.get('X-UL-Client-IP') ?? '';
    if (!/^[a-f\d]{64}$/i.test(supplied)
        || !timingSafeEqual(expected, Buffer.from(supplied, 'hex')) || !isIP(clientIp)) {
      return response.status(403).set('Cache-Control', 'no-store').end();
    }
    request.headers['x-forwarded-proto'] = 'https';
    request.headers['x-forwarded-for'] = clientIp;
    request.headers.host = host;
    request.headers['x-forwarded-host'] = host;
    next();
  };
}
