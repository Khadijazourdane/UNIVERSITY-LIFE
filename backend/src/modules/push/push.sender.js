import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

const invalidTokenCodes = new Set([
  'messaging/invalid-registration-token',
  'messaging/registration-token-not-registered',
]);
const notification = { title: 'University Life', body: 'Vous avez une nouvelle notification.' };
const webNotification = { type: 'university-life-push' };

export function createFirebaseMessaging(projectId) {
  const app = initializeApp({ projectId, credential: applicationDefault() }, 'university-life-push');
  return getMessaging(app);
}

export function createPushSender({ repository, messaging }) {
  return {
    async sendToUser(userId) {
      if (!repository || !messaging) return { status: 'disabled' };
      const result = { status: 'completed', sent: 0, invalid: 0, failed: 0 };
      try {
        const devices = await repository.activeDestinations(userId);
        for (let offset = 0; offset < devices.length; offset += 500) {
          const batch = devices.slice(offset, offset + 500);
          const responses = await messaging.sendEach(batch.map(({ jeton_fcm: token, plateforme }) =>
            plateforme === 'web' ? { token, data: webNotification } : { token, notification }));
          for (const [index, response] of responses.responses.entries()) {
            if (response.success) {
              result.sent += 1;
            } else if (invalidTokenCodes.has(response.error?.code)) {
              await repository.deactivateInvalid(batch[index]);
              result.invalid += 1;
            } else {
              result.failed += 1;
            }
          }
        }
      } catch {
        return { ...result, status: 'unavailable' };
      }
      return result;
    },
  };
}
