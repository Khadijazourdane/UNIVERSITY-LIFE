import assert from 'node:assert/strict';
import test from 'node:test';

import { createBusinessNotifications } from '../src/modules/push/business-notifications.js';

const notice = (audience) => ({ title: 'Information', message: 'Consultez votre espace.', audience });

function fixture({ query, sendToUser } = {}) {
  const timeline = [];
  const client = {
    async query(sql, parameters) {
      timeline.push(sql);
      return await query?.(sql, parameters) ?? { rows: [] };
    },
    release(discard) {
      timeline.push(discard ? 'DISCARD' : 'RELEASE');
    },
  };
  const service = createBusinessNotifications({
    pool: { connect: async () => client },
    pushSender: {
      async sendToUser(userId) {
        assert.equal(timeline.includes('COMMIT'), true);
        assert.equal(timeline.includes('RELEASE'), true);
        timeline.push(`PUSH ${userId}`);
        return sendToUser?.(userId);
      },
    },
  });
  return { service, timeline, client };
}

test('persists distinct individual recipients using the business transaction before sending', async () => {
  const { service, timeline, client } = fixture({
    query(sql, parameters) {
      if (!sql.startsWith('INSERT')) return;
      assert.match(sql, /RETURNING id_utilisateur/);
      assert.deepEqual(parameters[2], [3, 7]);
      return { rows: [{ id_utilisateur: 3 }, { id_utilisateur: 7 }] };
    },
  });
  const result = await service.commit(async (connection) => {
    assert.equal(connection, client);
    await connection.query('BUSINESS UPDATE');
    return { value: 'published', notification: notice({ userIds: [3, 3, 7] }) };
  });
  assert.deepEqual(result, { value: 'published', pushFailures: 0 });
  assert.equal(timeline[1], 'BUSINESS UPDATE');
  assert.ok(timeline[2].startsWith('INSERT'));
  assert.deepEqual(timeline.slice(3), ['COMMIT', 'RELEASE', 'PUSH 3', 'PUSH 7']);
});

test('resolves a group through its student profiles and ignores unrelated roles', async () => {
  const { service, timeline } = fixture({
    query(sql, parameters) {
      if (sql.startsWith('INSERT')) assert.equal(parameters[2], 12);
      if (sql.startsWith('SELECT')) {
        assert.match(sql, /u.role = 'etudiant'/);
        assert.match(sql, /e.id_groupe = \$1/);
        assert.deepEqual(parameters, [12]);
        return { rows: [{ id_utilisateur: 4 }] };
      }
    },
  });
  await service.commit(async () => ({ value: 1, notification: notice({ groupId: 12 }) }));
  assert.deepEqual(timeline.filter((step) => step.startsWith('PUSH')), ['PUSH 4']);
});

test('requires an explicit audience and rolls back an ambiguous group broadcast', async () => {
  const { service, timeline } = fixture();
  await assert.rejects(
    service.commit(async () => ({ notification: notice({ groupId: 12, allStudents: true }) })),
    /audience explicite/,
  );
  assert.deepEqual(timeline, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('reports Firebase failures after commit without rolling back or preventing other sends', async () => {
  const { service, timeline } = fixture({
    query(sql) {
      if (sql.startsWith('INSERT')) {
        return { rows: [1, 2, 3].map((id_utilisateur) => ({ id_utilisateur })) };
      }
    },
    sendToUser(userId) {
      if (userId === 1) throw new Error('provider detail');
      if (userId === 2) return { status: 'unavailable' };
      return { status: 'completed', sent: 1, failed: 0 };
    },
  });
  const result = await service.commit(async () => ({
    value: 'accepted',
    notification: notice({ userIds: [1, 2, 3] }),
  }));
  assert.deepEqual(result, { value: 'accepted', pushFailures: 2 });
  assert.deepEqual(timeline.slice(-5), ['COMMIT', 'RELEASE', 'PUSH 1', 'PUSH 2', 'PUSH 3']);
});

test('does not create or dispatch a notification for a replay that changes no row', async () => {
  const { service, timeline } = fixture();
  assert.deepEqual(await service.commit(async () => ({ value: 0 })), { value: 0, pushFailures: 0 });
  assert.deepEqual(timeline, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('does not dispatch a push when persistence or commit fails', async () => {
  for (const failure of ['INSERT', 'COMMIT']) {
    const { service, timeline } = fixture({
      query(sql) {
        if (sql.startsWith(failure)) throw new Error('database failure');
        if (sql.startsWith('INSERT')) return { rows: [{ id_utilisateur: 9 }] };
      },
    });
    await assert.rejects(service.commit(async () => ({ notification: notice({ userIds: [9] }) })));
    assert.deepEqual(timeline.slice(-2), ['ROLLBACK', 'RELEASE']);
    assert.ok(!timeline.some((step) => step.startsWith('PUSH')));
  }
});
