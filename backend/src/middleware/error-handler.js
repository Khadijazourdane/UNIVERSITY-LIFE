import multer from 'multer';

const bodyErrors = new Map([
  ['entity.parse.failed', { status: 400, message: 'Corps JSON invalide' }],
  ['request.aborted', { status: 400, message: 'Requête interrompue' }],
  ['request.size.invalid', { status: 400, message: 'Taille du corps invalide' }],
  ['entity.too.large', { status: 413, message: 'Corps JSON trop volumineux' }],
  ['charset.unsupported', { status: 415, message: 'Jeu de caractères non pris en charge' }],
  ['encoding.unsupported', { status: 415, message: 'Encodage du corps non pris en charge' }],
]);

const authErrors = new Map([
  ['INVALID_REQUEST', [400, 'Requête invalide.']],
  ['INVALID_SESSION_TRANSPORT', [400, 'Transport de session invalide ou ambigu.']],
  ['INVALID_CREDENTIALS', [401, 'Adresse ou mot de passe incorrect.']],
  ['INVALID_RESET_TOKEN', [400, 'Lien de récupération invalide ou expiré.']],
  ['SESSION_INVALID', [401, 'Session absente ou invalide.']],
  ['HTTPS_REQUIRED', [403, 'Une connexion HTTPS est requise.']],
  ['ORIGIN_FORBIDDEN', [403, 'Requête Web non autorisée.']],
  ['ROLE_FORBIDDEN', [403, 'Ce rôle ne permet pas cette opération.']],
  ['PASSWORD_CHANGE_REQUIRED', [403, 'Modifiez votre mot de passe temporaire avant d’accéder à cet espace.']],
  ['PASSWORD_UPDATE_CONFLICT', [409, 'Le mot de passe a déjà été modifié.']],
  ['PUSH_INSTALLATION_NOT_FOUND', [404, 'Installation introuvable.']],
  ['PUSH_INSTALLATION_CONFLICT', [409, 'Cette installation ou ce jeton est déjà associé.']],
  ['PUSH_REVISION_CONFLICT', [412, 'La liaison de cette installation a changé.']],
  ['PAYLOAD_TOO_LARGE', [413, 'Corps de requête trop volumineux.']],
  ['UNSUPPORTED_MEDIA_TYPE', [415, 'Le corps doit être un JSON pris en charge.']],
  ['CURRENT_PASSWORD_INVALID', [422, 'Mot de passe actuel incorrect.']],
  ['PASSWORD_POLICY', [422, 'Le nouveau mot de passe doit être différent et contenir entre 8 et 256 caractères Unicode.']],
  ['RATE_LIMITED', [429, 'Trop de tentatives. Réessayez plus tard.']],
  ['INTERNAL_ERROR', [500, 'Erreur interne du serveur.']],
  ['AUTH_UNAVAILABLE', [503, 'Service d’authentification temporairement indisponible.']],
  ['RECOVERY_UNAVAILABLE', [503, 'Service de récupération temporairement indisponible.']],
  ['PUSH_UNAVAILABLE', [503, 'Service de notifications push indisponible.']],
]);

// Erreurs métier de l'espace professeur : code -> [statut HTTP, message].
const teacherErrors = new Map([
  ['INVALID_MODULE_ID', [400, 'Identifiant de module invalide.']],
  ['INVALID_SESSION_ID', [400, 'Identifiant de séance invalide.']],
  ['INVALID_COURSE_ID', [400, 'Identifiant de cours invalide.']],
  ['INVALID_NOTIFICATION_ID', [400, 'Identifiant de notification invalide.']],
  ['INVALID_COURSE', [400, 'Titre, affectation ou fichier invalide.']],
  ['INVALID_GRADES', [400, 'Liste de notes invalide.']],
  ['INVALID_GRADE', [400, 'Note invalide : étudiant, type (ds, tp, examen) ou valeur entre 0 et 20 (null pour effacer un brouillon).']],
  ['INVALID_ATTENDANCE', [400, 'Liste de présences invalide.']],
  ['MODULE_NOT_ASSIGNED', [403, 'Ce module ne vous est pas affecté.']],
  ['STUDENT_NOT_ASSIGNED', [403, 'Cet étudiant ne fait pas partie de vos groupes.']],
  ['SESSION_NOT_ASSIGNED', [403, 'Cette séance ne vous est pas affectée.']],
  ['PROFESSOR_NOT_FOUND', [404, 'Profil professeur introuvable.']],
  ['ASSIGNMENT_NOT_FOUND', [404, 'Affectation introuvable.']],
  ['COURSE_NOT_FOUND', [404, 'Cours introuvable.']],
  ['COURSE_STORAGE_UNAVAILABLE', [503, 'Stockage PDF temporairement indisponible.']],
  ['NOTIFICATION_NOT_FOUND', [404, 'Notification introuvable.']],
  ['NO_GRADES_TO_PUBLISH', [409, 'Aucune note en brouillon à publier.']],
  ['GRADE_PUBLISHED', [409, 'Une note publiée ne peut pas être supprimée.']],
  ['FILE_LINK_INVALID', [403, 'Lien de téléchargement expiré ou invalide.']],
]);

// Erreurs métier de l'espace administrateur : code -> [statut HTTP, message].
const adminErrors = new Map([
  ['INVALID_ACCOUNT', [
  400,
  'Les informations du compte sont invalides.',
]],

['INVALID_ACCOUNT_PASSWORD', [
  422,
  'Le mot de passe initial doit contenir entre 8 et 256 caractères Unicode.',
]],
  ['INVALID_ID', [400, 'Identifiant invalide.']],
  ['INVALID_FILIERE', [400, 'Filière invalide : nom obligatoire (100 caractères maximum).']],
  ['INVALID_SEMESTRE', [400, 'Semestre invalide : nom et dates AAAA-MM-JJ, la fin doit suivre le début.']],
  ['INVALID_MODULE', [400, 'Module invalide : nom, code, filière et semestre obligatoires.']],
  ['INVALID_GROUPE', [400, 'Groupe invalide : nom et filière obligatoires.']],
  ['INVALID_ASSIGNMENT', [400, 'Affectation invalide : professeur, module et groupe obligatoires.']],
  ['INVALID_VALUE', [400, 'Valeur refusée par la base de données.']],
  ['REFERENCE_NOT_FOUND', [400, 'Un élément lié (filière, semestre, module, groupe ou professeur) n\u2019existe pas.']],
  ['NOT_FOUND', [404, 'Élément introuvable.']],
  ['INVALID_PLANNING', [400, 'Date, jour, horaires ou salle invalides.']],
  ['PLANNING_HAS_ATTENDANCE', [409, 'Cette séance contient des données d’appel.']],
  ['PLANNING_CONFLICT', [409, 'Conflit d’horaire : la salle, le professeur ou le groupe est déjà occupé à ce moment.']],
  ['INVALID_ANNOUNCEMENT', [400, 'Le titre et le message de l’annonce sont requis.']],
  ['DUPLICATE', [409, 'Cet élément existe déjà.']],
  ['IN_USE', [409, 'Suppression impossible : cet élément est encore utilisé.']],
]);

export class AuthError extends Error {
  constructor(code) {
    super(authErrors.get(code)?.[1] ?? authErrors.get('INTERNAL_ERROR')[1]);
    this.code = code;
  }
}

export function authErrorHandler(error, _request, response, next) {
  if (response.headersSent) {
    return next(new Error('La réponse HTTP a été interrompue.'));
  }

  let code = 'INTERNAL_ERROR';

  if (error instanceof AuthError && authErrors.has(error.code)) {
    code = error.code;
  } else {
    const bodyError = bodyErrors.get(error?.type);

    if (bodyError) {
      code = {
        400: 'INVALID_REQUEST',
        413: 'PAYLOAD_TOO_LARGE',
        415: 'UNSUPPORTED_MEDIA_TYPE',
      }[bodyError.status];
    } else {
      console.error('Erreur interne du module Auth.');
    }
  }

  const [status, message] = authErrors.get(code);

  return response.status(status).json({
    error: { code, message },
  });
}

export function errorHandler(error, _request, response, next) {
  if (response.headersSent) {
    return next(new Error('La réponse HTTP a été interrompue.'));
  }

  // Erreurs de session / rôle (401, 403...) levées par authenticate/authorize
  if (error instanceof AuthError) {
    return authErrorHandler(error, _request, response, next);
  }

  // Erreurs JSON
  const bodyError = bodyErrors.get(error?.type);

  if (bodyError) {
    return response.status(bodyError.status).json({
      error: bodyError.message,
    });
  }

  // Erreurs Multer
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return response.status(413).json({
        error: 'PDF file is too large. Maximum size is 15 MB.',
      });
    }

    return response.status(400).json({
      error: 'File upload failed.',
    });
  }

  // Fichier qui n'est pas PDF
  if (error?.message === 'PDF_ONLY') {
    return response.status(415).json({
      error: 'Only PDF files are allowed.',
    });
  }

  // Erreurs métier professeur et administrateur (validation, droits, ressource absente)
  const teacherError = teacherErrors.get(error?.message)
    ?? adminErrors.get(error?.message);

  if (teacherError) {
    return response.status(teacherError[0]).json({
      error: teacherError[1],
      code: error.message,
    });
  }

  console.error('Erreur HTTP interne.');

  return response.status(500).json({
    error: 'Erreur interne du serveur',
  });
}