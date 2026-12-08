import { createHash, createHmac } from 'node:crypto';

import { AuthError } from '../../middleware/error-handler.js';

const fields = `id_utilisateur, identifiant_installation, jeton_fcm, plateforme, actif,
  EXTRACT(EPOCH FROM date_derniere_activite)::text AS version`;
const advanceVersion = "GREATEST(clock_timestamp(), date_derniere_activite + INTERVAL '1 microsecond')";

export function createPushRepository(pool, revisionKey) {
  function revision(row) {
    const identity = [row.identifiant_installation, row.id_utilisateur, row.version];
    const digest = createHmac('sha256', revisionKey).update(JSON.stringify(identity)).digest('base64url');
    return `"${digest}"`;
  }

  function toInstallation(row) {
    return { installationId: row.identifiant_installation, platform: row.plateforme, active: row.actif, revision: revision(row) };
  }

  async function lockInstallation(installationId, operation) {
    const client = await pool.connect();
    let discard = false;
    try {
      await client.query('BEGIN');
      // Serialize creation and updates for this UUID, even before its first row.
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [installationId]);
      const { rows: [row] } = await client.query(
        `SELECT ${fields} FROM public.appareil WHERE identifiant_installation = $1 FOR UPDATE`, [installationId],
      );
      const result = await operation(client, row);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        discard = true;
      }
      if (error?.code === '23505') throw new AuthError('PUSH_INSTALLATION_CONFLICT');
      throw error;
    } finally {
      client.release(discard);
    }
  }

  return {
    async verifySchema() {
      await pool.query(`SELECT ${fields}, id_appareil, date_creation, date_mise_a_jour FROM public.appareil LIMIT 0`);
    },

    async find(userId, installationId) {
      const { rows: [row] } = await pool.query(
        `SELECT ${fields} FROM public.appareil WHERE identifiant_installation = $1 AND id_utilisateur = $2`,
        [installationId, userId],
      );
      return row ? toInstallation(row) : null;
    },

    register({ userId, installationId, platform, fcmToken, expectedRevision, ensureActive }) {
      return lockInstallation(installationId, async (client, row) => {
        ensureActive();
        if (row && row.id_utilisateur !== userId) throw new AuthError('PUSH_INSTALLATION_CONFLICT');
        if ((row ? revision(row) : undefined) !== expectedRevision) {
          throw new AuthError('PUSH_REVISION_CONFLICT');
        }

        // Reject conflicts before a UNIQUE error can put the token in a SQL log.
        const tokenKey = createHash('sha256').update(fcmToken).digest('hex');
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 1))', [tokenKey]);
        const duplicate = await client.query(
          'SELECT 1 FROM public.appareil WHERE jeton_fcm = $1 AND identifiant_installation <> $2',
          [fcmToken, installationId],
        );
        if (duplicate.rowCount !== 0) throw new AuthError('PUSH_INSTALLATION_CONFLICT');

        const values = [installationId, userId, fcmToken, platform];
        const { rows: [updated] } = await client.query(row
          ? `UPDATE public.appareil SET jeton_fcm = $3, plateforme = $4, actif = TRUE,
               date_mise_a_jour = clock_timestamp(), date_derniere_activite = ${advanceVersion}
             WHERE identifiant_installation = $1 AND id_utilisateur = $2 RETURNING ${fields}`
          : `INSERT INTO public.appareil (identifiant_installation, id_utilisateur, jeton_fcm, plateforme)
             VALUES ($1, $2, $3, $4) RETURNING ${fields}`, values);
        return toInstallation(updated);
      });
    },

    transferAtLogin({ userId, installationId, expectedRevision, ensureActive }) {
      return lockInstallation(installationId, async (client, row) => {
        ensureActive();
        if (!row || revision(row) !== expectedRevision) return null;
        const { rows: [updated] } = await client.query(
          `UPDATE public.appareil SET id_utilisateur = $2, actif = FALSE,
             date_mise_a_jour = clock_timestamp(), date_derniere_activite = ${advanceVersion}
           WHERE identifiant_installation = $1 RETURNING ${fields}`,
          [installationId, userId],
        );
        return revision(updated);
      });
    },

    deactivate(userId, installationId) {
      return lockInstallation(installationId, async (client, row) => {
        if (!row || row.id_utilisateur !== userId) return null;
        if (!row.actif) return revision(row);
        const { rows: [updated] } = await client.query(
          `UPDATE public.appareil SET actif = FALSE, date_mise_a_jour = clock_timestamp(),
             date_derniere_activite = ${advanceVersion}
           WHERE identifiant_installation = $1 RETURNING ${fields}`, [installationId],
        );
        return revision(updated);
      });
    },

    async activeDestinations(userId) {
      const { rows } = await pool.query(
        `SELECT ${fields} FROM public.appareil WHERE id_utilisateur = $1 AND actif`, [userId],
      );
      return rows;
    },

    async deactivateInvalid(row) {
      await pool.query(
        `UPDATE public.appareil SET actif = FALSE, date_mise_a_jour = clock_timestamp()
         WHERE identifiant_installation = $1 AND id_utilisateur = $2 AND jeton_fcm = $3
           AND EXTRACT(EPOCH FROM date_derniere_activite) = $4::numeric AND actif`,
        [row.identifiant_installation, row.id_utilisateur, row.jeton_fcm, row.version],
      );
    },
  };
}
