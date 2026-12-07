import { createHash, randomBytes } from 'node:crypto';

import { AuthError } from '../../middleware/error-handler.js';
import { normalizeAcademicEmail, readStrings, hasPasswordLength } from './auth.validation.js';

const resetToken = /^[A-Za-z0-9_-]{43}$/;
const maxPendingRequests = 32;

function fingerprint(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function createPasswordRecoveryService({ repository, passwords, sessions, mailer, webOrigin }) {
  let pending = 0;

  async function issueAndSend(email) {
    const token = randomBytes(32).toString('base64url');
    const digest = fingerprint(token);
    if (!await repository.issue(email, digest)) return;

    const url = new URL('/#/reset-password', webOrigin);
    url.hash += `?token=${token}`;
    try {
      await mailer.sendPasswordRecovery({ to: email, url: url.href });
    } catch {
      await repository.revoke(digest);
      throw new Error('Envoi de récupération interrompu.');
    }
  }

  return {
    request(input) {
      const { email } = readStrings(input, ['email']);
      const address = normalizeAcademicEmail(email);
      if (pending >= maxPendingRequests) throw new AuthError('RECOVERY_UNAVAILABLE');

      // Répondre avant la lecture du compte et avant toute interaction SMTP.
      pending += 1;
      setImmediate(async () => {
        try {
          await issueAndSend(address);
        } catch {
          console.error('Traitement de récupération Auth interrompu.');
        } finally {
          pending -= 1;
        }
      });
    },

    async reset(input) {
      const { token, newPassword } = readStrings(input, ['token', 'newPassword']);
      if (!resetToken.test(token)) throw new AuthError('INVALID_RESET_TOKEN');
      if (!hasPasswordLength(newPassword, 8)) throw new AuthError('PASSWORD_POLICY');

      const digest = fingerprint(token);
      let userId;
      try {
        userId = await repository.findActiveUser(digest);
        if (userId !== null) {
          const newHash = await passwords.hash(newPassword);
          if (!await repository.consume(userId, digest, newHash)) userId = null;
        }
      } catch {
        console.error('Réinitialisation Auth interrompue.');
        throw new AuthError('RECOVERY_UNAVAILABLE');
      }
      if (userId === null) throw new AuthError('INVALID_RESET_TOKEN');
      sessions.revokeUser(userId);
    },
  };
}
