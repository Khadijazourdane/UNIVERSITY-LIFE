/* global firebase */
'use strict';

self.addEventListener('notificationclick', (event) => {
  if (event.notification.tag !== 'university-life-push') return;
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    const app = windows.find((client) => new URL(client.url).pathname === '/');
    return app ? app.focus() : self.clients.openWindow('/');
  }));
});

importScripts('/firebase-push-config.js');
const config = self.universityLifeFirebasePushConfig;
if (!config?.projectId || !config.appId || !config.apiKey || !config.messagingSenderId) {
  throw new Error('Configuration Firebase Web incomplète.');
}
importScripts('https://www.gstatic.com/firebasejs/13.3.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.3.0/firebase-messaging-compat.js');
firebase.initializeApp(config);
firebase.messaging().onBackgroundMessage(({ data }) => {
  if (data?.type !== 'university-life-push') return;
  return self.registration.showNotification('University Life', {
    body: 'Vous avez une nouvelle notification.',
    tag: 'university-life-push',
  });
});
