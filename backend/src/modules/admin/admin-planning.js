import { Router } from 'express';

const days = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const time = /^([01]\d|2[0-3]):[0-5]\d$/;
const statement = {
  dated: {
    table: 'seance', id: 'id_seance', when: 'date_seance', type: 'date',
    fields: `to_char(s.date_seance, 'YYYY-MM-DD') AS date,
             a.id_professeur AS "teacherId", concat_ws(' ', u.prenom, u.nom) AS "teacherName",`,
    canWrite: `s.appel_enregistre_le IS NULL
               AND NOT EXISTS (SELECT 1 FROM absence ab WHERE ab.id_seance = s.id_seance)`,
    sort: 's.date_seance',
  },
  weekly: {
    table: 'emploi_du_temps', id: 'id_emploi', when: 'jour', type: 'text',
    fields: `initcap(s.jour) AS day,`,
    canWrite: 'TRUE',
    sort: `array_position(ARRAY['lundi','mardi','mercredi','jeudi','vendredi','samedi'], s.jour::text)`,
  },
};

function id(raw) {
  if ((typeof raw !== 'string' && typeof raw !== 'number')
      || !/^[1-9]\d*$/.test(String(raw)) || Number(raw) > 2147483647) {
    throw new Error('INVALID_ID');
  }
  return Number(raw);
}

function readSlot(body, dated) {
  const { date, day, startTime, endTime, room } = body ?? {};
  const instant = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T00:00:00Z`) : null;
  const when = dated ? date : (typeof day === 'string' ? day.trim().toLowerCase() : '');
  const validWhen = dated
    ? !!instant && Number.isFinite(instant.valueOf()) && !date.startsWith('0000') && instant.toISOString().startsWith(date)
    : days.includes(when);
  if (!validWhen || typeof startTime !== 'string' || typeof endTime !== 'string'
      || !time.test(startTime) || !time.test(endTime)
      || startTime >= endTime || typeof room !== 'string' || !room.trim() || room.trim().length > 30) {
    throw new Error('INVALID_PLANNING');
  }
  return {
    assignmentId: id(body.assignmentId), groupId: id(body.groupId),
    teacherId: dated ? id(body.teacherId) : null,
    when, startTime, endTime, room: room.trim(),
  };
}

async function notifyPlanning(client, assignmentIds) {
  const { rows } = await client.query(
    `SELECT p.id_utilisateur FROM affectation a JOIN professeur p USING (id_professeur)
     WHERE a.id_affectation = ANY($1::int[])
     UNION
     SELECT e.id_utilisateur FROM affectation a JOIN etudiant e USING (id_groupe)
     WHERE a.id_affectation = ANY($1::int[])`,
    [assignmentIds],
  );
  return {
    title: 'Planning mis à jour',
    message: 'Consultez le planning dans votre espace University Life.',
    audience: { userIds: rows.map((row) => row.id_utilisateur) },
  };
}

export function createAdminPlanningRouter({ pool, businessNotifications }) {
  const router = Router();
  const routes = [
    { path: '/seances', dated: true, sql: statement.dated },
    { path: '/emplois-du-temps', dated: false, sql: statement.weekly },
  ];
  for (const { path, dated, sql } of routes) {
    const { table, id: key, when, type, fields, sort, canWrite } = sql;
    router.get(path, async (_request, response) => {
      const { rows } = await pool.query(
        `SELECT s.${key} AS id, ${fields}
                to_char(s.heure_debut, 'HH24:MI') AS "startTime",
                to_char(s.heure_fin, 'HH24:MI') AS "endTime",
                s.salle AS room, a.id_groupe AS "groupId", g.nom AS "groupName",
                a.id_affectation AS "assignmentId", m.intitule AS "assignmentLabel"
         FROM ${table} s
         JOIN affectation a USING (id_affectation)
         JOIN groupe g ON g.id_groupe = a.id_groupe
         JOIN module m ON m.id_module = a.id_module
         JOIN professeur p ON p.id_professeur = a.id_professeur
         JOIN utilisateur u ON u.id_utilisateur = p.id_utilisateur
         ORDER BY ${sort}, s.heure_debut, s.${key}`,
      );
      response.json(rows);
    });

    // Refuse deux créneaux qui se chevauchent dans la même salle, ou pour le même professeur ou groupe.
    async function assertNoClash(client, input, slotId) {
      const { rows: [clash] } = await client.query(
        `SELECT 1 FROM ${table} s2
         JOIN affectation a2 ON a2.id_affectation = s2.id_affectation
         JOIN affectation a1 ON a1.id_affectation = $1
         WHERE s2.${when} = $2::${type}
           AND s2.heure_debut < $4::time AND s2.heure_fin > $3::time
           AND ($6::int IS NULL OR s2.${key} <> $6::int)
           AND (lower(btrim(s2.salle)) = lower($5::text)
                OR a2.id_professeur = a1.id_professeur
                OR a2.id_groupe = a1.id_groupe)
         LIMIT 1`,
        [input.assignmentId, input.when, input.startTime, input.endTime, input.room, slotId],
      );
      if (clash) throw new Error('PLANNING_CONFLICT');
    }

    async function save(request, response) {
      const input = readSlot(request.body, dated);
      const slotId = request.params.id === undefined ? null : id(request.params.id);
      const { value } = await businessNotifications.commit(async (client) => {
        // Sérialise les écritures d’un même calendrier et d’un même jour, toutes affectations confondues.
        await client.query(
          `SELECT pg_advisory_xact_lock(hashtext('university-life:' || $1::text), hashtext($2::text))`,
          [table, input.when],
        );
        const { rowCount } = await client.query(
          `SELECT id_affectation FROM affectation
           WHERE id_affectation = $1 AND id_groupe = $2
             AND ($3::int IS NULL OR id_professeur = $3) FOR UPDATE`,
          [input.assignmentId, input.groupId, input.teacherId],
        );
        if (rowCount !== 1) throw new Error('REFERENCE_NOT_FOUND');
        const values = [input.assignmentId, input.when, input.startTime, input.endTime, input.room];
        const same = `(id_affectation, ${when}, heure_debut, heure_fin, salle)
                     IS NOT DISTINCT FROM ($1::int, $2::${type}, $3::time, $4::time, $5::text)`;
        let previous;
        if (slotId !== null) {
          const { rows } = await client.query(
            `SELECT s.id_affectation, (${canWrite}) AS allowed, (${same}) AS unchanged
             FROM ${table} s WHERE s.${key} = $6 FOR UPDATE`, [...values, slotId],
          );
          previous = rows[0];
          if (!previous) throw new Error('NOT_FOUND');
          if (previous.unchanged) return { value: slotId };
          if (!previous.allowed) throw new Error('PLANNING_HAS_ATTENDANCE');
          await assertNoClash(client, input, slotId);
          await client.query(
            `UPDATE ${table} SET id_affectation = $1, ${when} = $2,
                heure_debut = $3, heure_fin = $4, salle = $5 ${dated ? '' : ', id_groupe = $7'}
             WHERE ${key} = $6`,
            dated ? [...values, slotId] : [...values, slotId, input.groupId],
          );
        } else {
          const { rows: [existing] } = await client.query(
            `SELECT ${key} AS id FROM ${table} WHERE ${same} LIMIT 1`, values,
          );
          if (existing) return { value: existing.id };
          await assertNoClash(client, input, null);
          const { rows: [created] } = await client.query(
            `INSERT INTO ${table} (id_affectation, ${when}, heure_debut, heure_fin, salle ${dated ? '' : ', id_groupe'})
             VALUES ($1, $2, $3, $4, $5 ${dated ? '' : ', $6'}) RETURNING ${key} AS id`,
            dated ? values : [...values, input.groupId],
          );
          return { value: created.id, notification: await notifyPlanning(client, [input.assignmentId]) };
        }
        return {
          value: slotId,
          notification: await notifyPlanning(client, [previous.id_affectation, input.assignmentId]),
        };
      });
      response.status(slotId === null ? 201 : 200).json({ id: value });
    }
    router.post(path, save);
    router.put(`${path}/:id`, save);
    router.delete(`${path}/:id`, async (request, response) => {
      const slotId = id(request.params.id);
      await businessNotifications.commit(async (client) => {
        const { rows: [slot] } = await client.query(
          `SELECT id_affectation, (${canWrite}) AS allowed FROM ${table} s WHERE s.${key} = $1 FOR UPDATE`, [slotId],
        );
        if (!slot) throw new Error('NOT_FOUND');
        if (!slot.allowed) throw new Error('PLANNING_HAS_ATTENDANCE');
        await client.query(`DELETE FROM ${table} WHERE ${key} = $1`, [slotId]);
        return { notification: await notifyPlanning(client, [slot.id_affectation]) };
      });
      response.sendStatus(204);
    });
  }

  router.get('/notifications', async (_request, response) => {
    const { rows } = await pool.query(
      `SELECT n.id_notification AS id, n.titre AS title, n.message,
              n.id_groupe AS "groupId", g.nom AS "groupName",
              to_char(n.date_envoi, 'DD/MM/YYYY HH24:MI') AS "sentAt"
       FROM notification n LEFT JOIN groupe g USING (id_groupe)
       WHERE n.id_utilisateur IS NULL ORDER BY n.id_notification DESC`,
    );
    response.json(rows);
  });
  router.post('/notifications', async (request, response) => {
    const { title, message, groupId } = request.body ?? {};
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 100
        || typeof message !== 'string' || !message.trim()) throw new Error('INVALID_ANNOUNCEMENT');
    const audience = groupId === '' || groupId == null ? { allStudents: true } : { groupId: id(groupId) };
    await businessNotifications.commit(async (client) => {
      if (audience.groupId) {
        const result = await client.query('SELECT 1 FROM groupe WHERE id_groupe = $1 FOR KEY SHARE', [audience.groupId]);
        if (!result.rowCount) throw new Error('REFERENCE_NOT_FOUND');
      }
      return { notification: { title: title.trim(), message: message.trim(), audience } };
    });
    response.sendStatus(204);
  });
  return router;
}