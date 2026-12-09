import {
  normalizeAcademicEmail,
  hasPasswordLength,
} from '../auth/auth.validation.js';
// Validation des données de l'espace administrateur, puis appel du dépôt.
// Les erreurs sont des `Error` dont le message est un code (voir error-handler.js).

// Convertit "3" ou 3 en entier positif. Renvoie null si la valeur est invalide.
// Flutter envoie les identifiants sous forme de texte.
function toId(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d+$/.test(value.trim())) return null;

  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

// Texte obligatoire, sans espaces au début ou à la fin, de longueur limitée.
function toText(value, maxLength) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 && text.length <= maxLength ? text : null;
}

// Date AAAA-MM-JJ qui existe vraiment (le 2027-02-30 est refusé).
function toDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? value
    : null;
}

function requireId(value) {
  const id = toId(value);
  if (id === null) throw new Error('INVALID_ID');
  return id;
}

function found(result) {
  if (!result) throw new Error('NOT_FOUND');
  return result;
}

function checkFiliere(body = {}) {
  const name = toText(body.name, 100);
  const description = body.description == null ? '' : body.description;

  if (!name || typeof description !== 'string' || description.length > 500) {
    throw new Error('INVALID_FILIERE');
  }
  return { name, description: description.trim() };
}

function checkSemestre(body = {}) {
  const name = toText(body.name, 50);
  const startDate = toDate(body.startDate);
  const endDate = toDate(body.endDate);

  if (!name || !startDate || !endDate || endDate <= startDate) {
    throw new Error('INVALID_SEMESTRE');
  }
  return { name, startDate, endDate };
}

function checkModule(body = {}) {
  const name = toText(body.name, 150);
  const code = toText(body.code, 20);
  const filiereId = toId(body.filiereId);
  const semesterId = toId(body.semesterId);

  if (!name || !code || !filiereId || !semesterId) {
    throw new Error('INVALID_MODULE');
  }
  return { name, code, filiereId, semesterId };
}

function checkGroupe(body = {}) {
  const name = toText(body.name, 50);
  const filiereId = toId(body.filiereId);

  if (!name || !filiereId) throw new Error('INVALID_GROUPE');
  return { name, filiereId };
}

function checkAffectation(body = {}) {
  const teacherId = toId(body.teacherId);
  const moduleId = toId(body.moduleId);
  const groupId = toId(body.groupId);

  if (!teacherId || !moduleId || !groupId) throw new Error('INVALID_ASSIGNMENT');
  return { teacherId, moduleId, groupId };
}
function checkAccount(body, role, creating = true) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('INVALID_ACCOUNT');
  }

  const firstName = toText(body.firstName, 60);
  const lastName = toText(body.lastName, 60);

  if (!firstName || !lastName) {
    throw new Error('INVALID_ACCOUNT');
  }

  const email = normalizeAcademicEmail(body.email);

  const account = {
    firstName,
    lastName,
    email,
  };

  if (creating) {
    if (!hasPasswordLength(body.password, 8)) {
      throw new Error('INVALID_ACCOUNT_PASSWORD');
    }

    account.password = body.password;
  } else if (Object.hasOwn(body, 'password')) {
    throw new Error('INVALID_ACCOUNT');
  }

  if (role === 'etudiant') {
    const raw = body.groupId;

    account.groupId =
      raw === null || raw === undefined || raw === ''
        ? null
        : toId(raw);

    if (
      raw !== null &&
      raw !== undefined &&
      raw !== '' &&
      account.groupId === null
    ) {
      throw new Error('INVALID_GROUPE');
    }
  }

  if (role === 'professeur') {
    const speciality = body.speciality ?? '';

    if (
      typeof speciality !== 'string' ||
      speciality.trim().length > 100
    ) {
      throw new Error('INVALID_ACCOUNT');
    }

    account.speciality = speciality.trim();
  }

  return account;
}
export function createAdminService(repository, passwords) {
  return {
    // Filières
    getFilieres: () => repository.getFilieres(),
    async createFiliere(body) {
      return repository.createFiliere(checkFiliere(body));
    },
    async updateFiliere(id, body) {
      return found(await repository.updateFiliere(requireId(id), checkFiliere(body)));
    },
    async deleteFiliere(id) {
      found(await repository.deleteFiliere(requireId(id)));
    },

    // Semestres
    getSemestres: () => repository.getSemestres(),
    async createSemestre(body) {
      return repository.createSemestre(checkSemestre(body));
    },
    async updateSemestre(id, body) {
      return found(await repository.updateSemestre(requireId(id), checkSemestre(body)));
    },
    async deleteSemestre(id) {
      found(await repository.deleteSemestre(requireId(id)));
    },

    // Modules
    getModules: () => repository.getModules(),
    async createModule(body) {
      return repository.createModule(checkModule(body));
    },
    async updateModule(id, body) {
      return found(await repository.updateModule(requireId(id), checkModule(body)));
    },
    async deleteModule(id) {
      found(await repository.deleteModule(requireId(id)));
    },

    // Groupes
    getGroupes: () => repository.getGroupes(),
    async createGroupe(body) {
      return repository.createGroupe(checkGroupe(body));
    },
    async updateGroupe(id, body) {
      return found(await repository.updateGroupe(requireId(id), checkGroupe(body)));
    },
    async deleteGroupe(id) {
      found(await repository.deleteGroupe(requireId(id)));
    },

    // Affectations
    getAffectations: () => repository.getAffectations(),
    async createAffectation(body) {
      return repository.createAffectation(checkAffectation(body));
    },
    async updateAffectation(id, body) {
      return found(
        await repository.updateAffectation(requireId(id), checkAffectation(body)),
      );
    },
    async deleteAffectation(id) {
      found(await repository.deleteAffectation(requireId(id)));
    },

    async createStudent(body) {
      const account = checkAccount(body, 'etudiant');
      const passwordHash = await passwords.hash(account.password);

      delete account.password;

      return repository.createAccount({
        ...account,
        role: 'etudiant',
        passwordHash,
      });
    },

    async createTeacher(body) {
      const account = checkAccount(body, 'professeur');
      const passwordHash = await passwords.hash(account.password);

      delete account.password;

      return repository.createAccount({
        ...account,
        role: 'professeur',
        passwordHash,
      });
    },
    async updateStudent(id, body) {
      const role = 'etudiant';
      return found(await repository.updateAccount(requireId(id), { ...checkAccount(body, role, false), role }));
    },
    async updateTeacher(id, body) {
      const role = 'professeur';
      return found(await repository.updateAccount(requireId(id), { ...checkAccount(body, role, false), role }));
    },

    // Listes pour les écrans d'affectation
    getProfesseurs: () => repository.getProfesseurs(),
    getEtudiants: () => repository.getEtudiants(),
    getDashboard: () => repository.getDashboard(),

    // groupId absent, null ou vide : l'étudiant n'a plus de groupe.
    async setStudentGroup(studentId, body = {}) {
      const id = requireId(studentId);
      const raw = body.groupId;
      const withoutGroup = raw === null || raw === undefined || raw === '';
      const groupId = withoutGroup ? null : toId(raw);

      if (!withoutGroup && groupId === null) throw new Error('INVALID_GROUPE');
      found(await repository.setStudentGroup(id, groupId));
    },
  };
}