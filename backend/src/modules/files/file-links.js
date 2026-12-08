import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// Liens de téléchargement signés et de très courte durée.
//
// Un navigateur ou une application Android qui ouvre un PDF n'envoie ni le
// jeton Bearer ni toujours le cookie de session. Le serveur vérifie donc les
// droits au moment de DEMANDER le lien (route authentifiée), puis signe
// « ce cours, jusqu'à telle heure ». Le lien ne vaut que pour ce cours et
// expire vite ; il ne donne accès à rien d'autre.
//
// Sans `secret` fourni, une clé aléatoire est créée au démarrage : les liens
// ne survivent pas à un redémarrage, ce qui est sans importance pour 60 s.
export function createFileLinks({
  secret = randomBytes(32),
  ttlSeconds = 60,
  now = () => Date.now(),
} = {}) {
  function sign(courseId, expiresAt) {
    return createHmac('sha256', secret)
      .update(`course:${courseId}:${expiresAt}`)
      .digest('base64url');
  }

  return {
    ttlSeconds,

    create(courseId) {
      const expiresAt = Math.floor(now() / 1000) + ttlSeconds;
      const signature = sign(courseId, expiresAt);

      return {
        path: `/api/files/courses/${courseId}?exp=${expiresAt}&sig=${signature}`,
        expiresInSeconds: ttlSeconds,
      };
    },

    verify(courseId, expiresAt, signature) {
      const expiry = Number(expiresAt);

      if (
        !Number.isSafeInteger(expiry) ||
        typeof signature !== 'string' ||
        expiry * 1000 < now()
      ) {
        return false;
      }

      const expected = Buffer.from(sign(courseId, expiry));
      const given = Buffer.from(signature);

      return (
        expected.length === given.length && timingSafeEqual(expected, given)
      );
    },
  };
}