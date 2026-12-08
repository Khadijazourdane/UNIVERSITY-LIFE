import { Router } from 'express';
import multer from 'multer';

import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 0 },
});

export function createAdminAttestationsRouter({ authService, repository }) {
  const router = Router();
  router.use(authenticate(authService), authorize('admin'));
  router.use((_request, response, next) => {
    if (!repository) {
      return response.status(503).json({ error: 'Les attestations sont indisponibles.' });
    }
    return next();
  });

  router.param('id', (request, response, next, rawId) => {
    const id = Number(rawId);
    if (!/^[1-9]\d*$/.test(rawId) || id > 2147483647) {
      return response.status(404).json({ error: 'Demande introuvable.' });
    }
    request.attestationId = id;
    return next();
  });

  router.get('/', async (_request, response) => response.json(await repository.list()));

  router.post('/:id/pdf', upload.single('file'), async (request, response) => {
    const file = request.file;
    if (file?.mimetype !== 'application/pdf'
        || file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return response.status(415).json({ error: 'Un fichier PDF est requis.' });
    }
    if (!await repository.publish(request.attestationId, file.buffer)) {
      return response.status(409).json({ error: 'Cette demande ne peut plus être publiée.' });
    }
    return response.sendStatus(204);
  });

  router.put('/:id', async (request, response) => {
    const reason = request.body?.reason ?? '';
    if (request.body?.status !== 'refused' || typeof reason !== 'string' || reason.length > 1000) {
      return response.status(400).json({ error: 'Décision invalide.' });
    }
    if (!await repository.refuse(request.attestationId, reason.trim())) {
      return response.status(409).json({ error: 'Cette demande ne peut plus être refusée.' });
    }
    return response.sendStatus(204);
  });

  return router;
}
