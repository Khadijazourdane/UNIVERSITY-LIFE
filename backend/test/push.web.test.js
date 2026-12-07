import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

import { createPushSender } from '../src/modules/push/push.sender.js';

test('le serveur envoie le marqueur générique Web et conserve la notification Android', async () => {
  const sender = createPushSender({
    repository: {
      async activeDestinations() {
        return [
          { plateforme: 'web', jeton_fcm: 'fixture-web' },
          { plateforme: 'android', jeton_fcm: 'fixture-android' },
        ];
      },
    },
    messaging: {
      async sendEach(messages) {
        assert.deepEqual(messages, [
          { token: 'fixture-web', data: { type: 'university-life-push' } },
          { token: 'fixture-android', notification: {
            title: 'University Life', body: 'Vous avez une nouvelle notification.',
          } },
        ]);
        return { responses: [{ success: true }, { success: true }] };
      },
    },
  });
  assert.equal((await sender.sendToUser(1)).sent, 2);
});

test('le worker affiche le message Web générique et ramène le client au premier plan', async () => {
  const source = await readFile(new URL('../../web/firebase-messaging-sw.js', import.meta.url), 'utf8');
  const notifications = [];
  const calls = [];
  let onBackground;
  let onClick;
  let windows = [];
  const self = {
    universityLifeFirebasePushConfig: {
      projectId: 'fixture', appId: 'fixture', apiKey: 'fixture', messagingSenderId: 'fixture',
    },
    addEventListener(_type, callback) { onClick = callback; },
    registration: {
      async showNotification(title, { body, tag }) { notifications.push({ title, body, tag }); },
    },
    clients: {
      async matchAll() { return windows; },
      async openWindow(path) { calls.push(path); },
    },
  };
  runInNewContext(source, { self, URL, importScripts() {}, firebase: {
    initializeApp() {},
    messaging: () => ({ onBackgroundMessage(callback) { onBackground = callback; } }),
  } });
  await onBackground({ data: { type: 'unrelated' } });
  await onBackground({ data: { type: 'university-life-push', body: 'champ ignoré' } });
  assert.deepEqual(notifications, [{
    title: 'University Life', body: 'Vous avez une nouvelle notification.', tag: 'university-life-push',
  }]);

  let operation;
  const click = () => onClick({
    notification: { tag: 'university-life-push', close() {} },
    stopImmediatePropagation() {},
    waitUntil(promise) { operation = promise; },
  });
  click();
  await operation;
  windows = [{ url: 'https://university.test/#/teacher', async focus() { calls.push('focus'); } }];
  click();
  await operation;
  assert.deepEqual(calls, ['/', 'focus']);
});
