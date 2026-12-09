export function createAdminController(service) {
  return {
    // Tableau de bord
    async dashboard(req, res) {
      res.json(await service.getDashboard());
    },

    // Filières
    async filieres(req, res) {
      res.json(await service.getFilieres());
    },
    async createFiliere(req, res) {
      res.status(201).json(await service.createFiliere(req.body));
    },
    async updateFiliere(req, res) {
      res.json(await service.updateFiliere(req.params.id, req.body));
    },
    async deleteFiliere(req, res) {
      await service.deleteFiliere(req.params.id);
      res.status(204).end();
    },

    // Semestres
    async semestres(req, res) {
      res.json(await service.getSemestres());
    },
    async createSemestre(req, res) {
      res.status(201).json(await service.createSemestre(req.body));
    },
    async updateSemestre(req, res) {
      res.json(await service.updateSemestre(req.params.id, req.body));
    },
    async deleteSemestre(req, res) {
      await service.deleteSemestre(req.params.id);
      res.status(204).end();
    },

    // Modules
    async modules(req, res) {
      res.json(await service.getModules());
    },
    async createModule(req, res) {
      res.status(201).json(await service.createModule(req.body));
    },
    async updateModule(req, res) {
      res.json(await service.updateModule(req.params.id, req.body));
    },
    async deleteModule(req, res) {
      await service.deleteModule(req.params.id);
      res.status(204).end();
    },

    // Groupes
    async groupes(req, res) {
      res.json(await service.getGroupes());
    },
    async createGroupe(req, res) {
      res.status(201).json(await service.createGroupe(req.body));
    },
    async updateGroupe(req, res) {
      res.json(await service.updateGroupe(req.params.id, req.body));
    },
    async deleteGroupe(req, res) {
      await service.deleteGroupe(req.params.id);
      res.status(204).end();
    },

    // Affectations
    async affectations(req, res) {
      res.json(await service.getAffectations());
    },
    async createAffectation(req, res) {
      res.status(201).json(await service.createAffectation(req.body));
    },
    async updateAffectation(req, res) {
      res.json(await service.updateAffectation(req.params.id, req.body));
    },
    async deleteAffectation(req, res) {
      await service.deleteAffectation(req.params.id);
      res.status(204).end();
    },
    async createStudent(req, res) {
      res.status(201).json(await service.createStudent(req.body));
    },
    async createTeacher(req, res) {
      res.status(201).json(await service.createTeacher(req.body));
    },
    async updateStudent(req, res) {
      res.json(await service.updateStudent(req.params.id, req.body));
    },
    async updateTeacher(req, res) {
      res.json(await service.updateTeacher(req.params.id, req.body));
    },
    // Listes pour les écrans d'affectation
    async professeurs(req, res) {
      res.json(await service.getProfesseurs());
    },
    async etudiants(req, res) {
      res.json(await service.getEtudiants());
    },
    async setStudentGroup(req, res) {
      await service.setStudentGroup(req.params.id, req.body);
      res.status(204).end();
    },
  };
}