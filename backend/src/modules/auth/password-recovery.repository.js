export function createPostgresPasswordRecoveryRepository(pool) {
  async function transact(operation) {
    const client = await pool.connect();
    let discard = false;
    try {
      await client.query('BEGIN');
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        discard = true;
      }
      throw error;
    } finally {
      client.release(discard);
    }
  }

  return {
    async verifySchema() {
      await pool.query(
        `SELECT r.id_reinitialisation, r.empreinte_jeton, r.date_creation, r.date_expiration,
                r.date_utilisation, r.date_revocation, u.mot_de_passe, u.changement_mdp_requis
         FROM public.reinitialisation_mdp AS r
         JOIN public.utilisateur AS u USING (id_utilisateur)
         LIMIT 0`,
      );
    },

    issue(email, digest) {
      return transact(async (client) => {
        const { rows: [account] } = await client.query(
          'SELECT id_utilisateur FROM public.utilisateur WHERE email = $1 FOR UPDATE', [email],
        );
        if (!account) return false;

        await client.query(
          `UPDATE public.reinitialisation_mdp SET date_revocation = clock_timestamp()
           WHERE id_utilisateur = $1 AND date_utilisation IS NULL AND date_revocation IS NULL`,
          [account.id_utilisateur],
        );
        await client.query(
          `INSERT INTO public.reinitialisation_mdp
             (id_utilisateur, empreinte_jeton, date_creation, date_expiration)
           SELECT $1, $2, instant, instant + INTERVAL '15 minutes'
           FROM (SELECT clock_timestamp() AS instant) AS horloge`,
          [account.id_utilisateur, digest],
        );
        return true;
      });
    },

    async revoke(digest) {
      await pool.query(
        `UPDATE public.reinitialisation_mdp SET date_revocation = clock_timestamp()
         WHERE empreinte_jeton = $1 AND date_utilisation IS NULL AND date_revocation IS NULL`, [digest],
      );
    },

    async findActiveUser(digest) {
      const { rows: [match] } = await pool.query(
        `SELECT id_utilisateur FROM public.reinitialisation_mdp
         WHERE empreinte_jeton = $1 AND date_utilisation IS NULL AND date_revocation IS NULL
           AND date_expiration > clock_timestamp()`, [digest],
      );
      return match?.id_utilisateur ?? null;
    },

    consume(userId, digest, newHash) {
      return transact(async (client) => {
        // Même ordre de verrouillage que pour l’émission, compte puis jetons.
        const locked = await client.query(
          'SELECT id_utilisateur FROM public.utilisateur WHERE id_utilisateur = $1 FOR UPDATE', [userId],
        );
        if (locked.rowCount !== 1) return false;

        const used = await client.query(
          `UPDATE public.reinitialisation_mdp SET date_utilisation = clock_timestamp()
           WHERE id_utilisateur = $1 AND empreinte_jeton = $2
             AND date_utilisation IS NULL AND date_revocation IS NULL
             AND date_expiration > clock_timestamp()`,
          [userId, digest],
        );
        if (used.rowCount !== 1) return false;

        const updated = await client.query(
          `UPDATE public.utilisateur SET mot_de_passe = $2, changement_mdp_requis = FALSE
           WHERE id_utilisateur = $1`, [userId, newHash],
        );
        if (updated.rowCount !== 1) throw new Error('Mise à jour de récupération interrompue.');
        return true;
      });
    },
  };
}
