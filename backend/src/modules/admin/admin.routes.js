import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { createAdminController } from './admin.controller.js';
import { createAdminService } from './admin.service.js';

export function createAdminRouter({ authService, repository }) {
  const router = Router();
  const controller = createAdminController(createAdminService(repository));

  router.use(authenticate(authService));
  router.use(authorize('admin'));

  router.get('/filieres', controller.filieres);
  router.post('/filieres', controller.createFiliere);
  router.put('/filieres/:id', controller.updateFiliere);
  router.delete('/filieres/:id', controller.deleteFiliere);

  router.get('/semestres', controller.semestres);
  router.post('/semestres', controller.createSemestre);
  router.put('/semestres/:id', controller.updateSemestre);
  router.delete('/semestres/:id', controller.deleteSemestre);

  router.get('/modules', controller.modules);
  router.post('/modules', controller.createModule);
  router.put('/modules/:id', controller.updateModule);
  router.delete('/modules/:id', controller.deleteModule);

  router.get('/groupes', controller.groupes);
  router.post('/groupes', controller.createGroupe);
  router.put('/groupes/:id', controller.updateGroupe);
  router.delete('/groupes/:id', controller.deleteGroupe);

  router.get('/affectations', controller.affectations);
  router.post('/affectations', controller.createAffectation);
  router.put('/affectations/:id', controller.updateAffectation);
  router.delete('/affectations/:id', controller.deleteAffectation);

  router.get('/professeurs', controller.professeurs);
  router.get('/etudiants', controller.etudiants);
  router.put('/etudiants/:id/groupe', controller.setStudentGroup);

  return router;
}
