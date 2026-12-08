import multer from 'multer';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

import { courseUploadDirectory as uploadDirectory } from '../modules/teacher/course-files.js';

export { uploadDirectory };

// Créer automatiquement le dossier s'il n'existe pas.
mkdirSync(uploadDirectory, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, uploadDirectory);
  },

  filename: (_req, file, callback) => {
    const filename = `${randomUUID()}.pdf`;
    callback(null, filename);
  },
});

function pdfFileFilter(_req, file, callback) {
  const extension = path.extname(file.originalname).toLowerCase();

  if (extension !== '.pdf' || file.mimetype !== 'application/pdf') {
    return callback(new Error('PDF_ONLY'));
  }

  callback(null, true);
}

export const uploadCoursePdf = multer({
  storage,
  fileFilter: pdfFileFilter,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB maximum
  },
});
