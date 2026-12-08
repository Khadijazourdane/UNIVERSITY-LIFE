function validId(id) {
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
}

async function persistNotification(client, { title, message, audience }) {
  if (!audience || Object.keys(audience).length !== 1) {
    throw new TypeError('La notification métier exige une audience explicite.');
  }

  if (Array.isArray(audience.userIds)) {
    const ids = [...new Set(audience.userIds)];
    if (!ids.every(validId)) throw new TypeError('Destinataire de notification invalide.');
    if (ids.length === 0) return [];
    const { rows } = await client.query(
      `INSERT INTO public.notification (titre, message, id_utilisateur)
       SELECT $1, $2, u.id_utilisateur
       FROM public.utilisateur u
       WHERE u.id_utilisateur = ANY($3::int[])
       RETURNING id_utilisateur`,
      [title, message, ids],
    );
    if (rows.length !== ids.length) throw new Error('Destinataire de notification introuvable.');
    return rows.map((row) => row.id_utilisateur);
  }

  const groupId = audience.groupId;
  if (!validId(groupId) && audience.allStudents !== true) {
    throw new TypeError('Audience de notification invalide.');
  }
  await client.query(
    'INSERT INTO public.notification (titre, message, id_groupe) VALUES ($1, $2, $3)',
    [title, message, groupId ?? null],
  );
  const { rows } = await client.query(
    `SELECT e.id_utilisateur
     FROM public.etudiant e
     JOIN public.utilisateur u USING (id_utilisateur)
     WHERE u.role = 'etudiant'
       AND ($1::int IS NULL OR e.id_groupe = $1)`,
    [groupId ?? null],
  );
  return rows.map((row) => row.id_utilisateur);
}

export function createBusinessNotifications({ pool, pushSender, reportFailures = () => {} }) {
  return {
    // The operation must use this client and return a notification only for a
    // new business transition. A replay that changes nothing returns no notification.
    async commit(operation) {
      const client = await pool.connect();
      let value;
      let recipients = [];
      let discardedConnection = false;
      try {
        await client.query('BEGIN');
        const outcome = await operation(client);
        value = outcome.value;
        if (outcome.notification) recipients = await persistNotification(client, outcome.notification);
        await client.query('COMMIT');
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          discardedConnection = true;
        }
        throw error;
      } finally {
        client.release(discardedConnection);
      }

      let pushFailures = 0;
      if (pushSender) {
        for (let start = 0; start < recipients.length; start += 10) {
          const results = await Promise.allSettled(recipients.slice(start, start + 10)
            .map(async (userId) => pushSender.sendToUser(userId)));
          pushFailures += results.filter((result) =>
            result.status === 'rejected'
            || result.value?.status === 'unavailable'
            || result.value?.failed > 0,
          ).length;
        }
      }
      if (pushFailures) reportFailures(pushFailures);
      return { value, pushFailures };
    },
  };
}
