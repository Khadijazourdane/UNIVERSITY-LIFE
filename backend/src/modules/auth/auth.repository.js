// Les lectures renvoient null ou un compte. La mise à jour compare l’état
// attendu et le hash dans l’écriture qui enregistre le nouveau hash
// et lève l’obligation. Un état attendu omis signifie false.
export function requireAuthRepository(repository) {
  for (const method of ['findByEmail', 'findById', 'updatePassword']) {
    if (typeof repository?.[method] !== 'function') {
      throw new TypeError(`Le dépôt Auth doit fournir ${method}().`);
    }
  }
  return repository;
}

export class AuthRepositoryUnavailableError extends Error {}

const userFields = `id_utilisateur, nom, prenom, email, mot_de_passe, role,
  changement_mdp_requis AS "passwordChangeRequired"`;

export function createPostgresAuthRepository(pool) {
  async function query(text, values) {
    try {
      return await pool.query(text, values);
    } catch (error) {
      if (error?.code === '42703') {
        throw new AuthRepositoryUnavailableError('Schéma PostgreSQL Auth incompatible. Vérifiez la migration EF-05.');
      }
      throw new AuthRepositoryUnavailableError('Le stockage PostgreSQL Auth est indisponible.');
    }
  }

  return {
    async findByEmail(email) {
      const result = await query(`SELECT ${userFields} FROM public.utilisateur WHERE email = $1`, [email]);
      return result.rows[0] ?? null;
    },
    async findById(userId) {
      const result = await query(`SELECT ${userFields} FROM public.utilisateur WHERE id_utilisateur = $1`, [userId]);
      return result.rows[0] ?? null;
    },
    async updatePassword({ userId, expectedHash, newHash, expectedPasswordChangeRequired = false }) {
      const result = await query(
        `UPDATE public.utilisateur
         SET mot_de_passe = $3, changement_mdp_requis = FALSE
         WHERE id_utilisateur = $1 AND mot_de_passe = $2 AND changement_mdp_requis = $4`,
        [userId, expectedHash, newHash, expectedPasswordChangeRequired],
      );
      return result.rowCount === 1;
    },
  };
}
