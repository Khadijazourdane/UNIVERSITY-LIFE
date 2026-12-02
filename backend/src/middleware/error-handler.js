import multer from 'multer';

const bodyErrors = new Map([
  ['entity.parse.failed', { status: 400, message: 'Invalid JSON body' }],
  ['request.aborted', { status: 400, message: 'Request interrupted' }],
  ['request.size.invalid', { status: 400, message: 'Invalid request size' }],
  ['entity.too.large', { status: 413, message: 'JSON body too large' }],
  ['charset.unsupported', { status: 415, message: 'Unsupported charset' }],
  ['encoding.unsupported', { status: 415, message: 'Unsupported encoding' }],
]);

const authErrors = new Map([
  ['INVALID_REQUEST', [400, 'Invalid request.']],
  ['INVALID_SESSION_TRANSPORT', [400, 'Invalid session transport.']],
  ['INVALID_CREDENTIALS', [401, 'Incorrect email or password.']],
  ['SESSION_INVALID', [401, 'Missing or invalid session.']],
  ['HTTPS_REQUIRED', [403, 'HTTPS connection required.']],
  ['ORIGIN_FORBIDDEN', [403, 'Unauthorized web request.']],
  ['ROLE_FORBIDDEN', [403, 'Your role cannot perform this operation.']],
  ['PASSWORD_UPDATE_CONFLICT', [409, 'Password has already been changed.']],
  ['PAYLOAD_TOO_LARGE', [413, 'Request body too large.']],
  ['UNSUPPORTED_MEDIA_TYPE', [415, 'Unsupported request body.']],
  ['CURRENT_PASSWORD_INVALID', [422, 'Incorrect current password.']],
  ['PASSWORD_POLICY', [422, 'Password must contain between 8 and 256 Unicode characters.']],
  ['RATE_LIMITED', [429, 'Too many attempts. Try again later.']],
  ['INTERNAL_ERROR', [500, 'Internal server error.']],
  ['AUTH_UNAVAILABLE', [503, 'Authentication service temporarily unavailable.']],
]);

// Erreurs métier de l'espace professeur : code -> [statut HTTP, message].
const teacherErrors = new Map([
  ['INVALID_MODULE_ID', [400, 'Identifiant de module invalide.']],
  ['INVALID_SESSION_ID', [400, 'Identifiant de séance invalide.']],
  ['INVALID_COURSE_ID', [400, 'Identifiant de cours invalide.']],
  ['INVALID_COURSE', [400, 'Titre, affectation ou fichier invalide.']],
  ['INVALID_GRADES', [400, 'Liste de notes invalide.']],
  ['INVALID_GRADE', [400, 'Note invalide : étudiant, type (ds, tp, examen) ou valeur entre 0 et 20.']],
  ['INVALID_ATTENDANCE', [400, 'Liste de présences invalide.']],
  ['MODULE_NOT_ASSIGNED', [403, 'Ce module ne vous est pas affecté.']],
  ['STUDENT_NOT_ASSIGNED', [403, 'Cet étudiant ne fait pas partie de vos groupes.']],
  ['SESSION_NOT_ASSIGNED', [403, 'Cette séance ne vous est pas affectée.']],
  ['PROFESSOR_NOT_FOUND', [404, 'Profil professeur introuvable.']],
  ['ASSIGNMENT_NOT_FOUND', [404, 'Affectation introuvable.']],
  ['COURSE_NOT_FOUND', [404, 'Cours introuvable.']],
    ['NO_GRADES_TO_PUBLISH', [409, 'Aucune note enregistrée à publier pour ce module.']],
]);

// Erreurs métier de l'espace administrateur : code -> [statut HTTP, message].
const adminErrors = new Map([
  ['INVALID_ID', [400, 'Identifiant invalide.']],
  ['INVALID_FILIERE', [400, 'Filière invalide : nom obligatoire (100 caractères maximum).']],
  ['INVALID_SEMESTRE', [400, 'Semestre invalide : nom et dates AAAA-MM-JJ, la fin doit suivre le début.']],
  ['INVALID_MODULE', [400, 'Module invalide : nom, code, filière et semestre obligatoires.']],
  ['INVALID_GROUPE', [400, 'Groupe invalide : nom et filière obligatoires.']],
  ['INVALID_ASSIGNMENT', [400, 'Affectation invalide : professeur, module et groupe obligatoires.']],
  ['INVALID_VALUE', [400, 'Valeur refusée par la base de données.']],
  ['REFERENCE_NOT_FOUND', [400, 'Un élément lié (filière, semestre, module, groupe ou professeur) n\u2019existe pas.']],
  ['NOT_FOUND', [404, 'Élément introuvable.']],
  ['DUPLICATE', [409, 'Cet élément existe déjà.']],
  ['IN_USE', [409, 'Suppression impossible : cet élément est encore utilisé.']],
]);

export class AuthError extends Error {
  constructor(code) {
    super(authErrors.get(code)?.[1] ?? 'Authentication error');
    this.code = code;
  }
}

export function authErrorHandler(error, _request, response, next) {
  if (response.headersSent) {
    return next(error);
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
      console.error('Authentication error:', error);
    }
  }

  const [status, message] = authErrors.get(code);

  return response.status(status).json({
    error: { code, message },
  });
}

export function errorHandler(error, _request, response, next) {
  if (response.headersSent) {
    return next(error);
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

  console.error('HTTP error:', error);

  return response.status(500).json({
    error: 'Internal server error.',
  });
}