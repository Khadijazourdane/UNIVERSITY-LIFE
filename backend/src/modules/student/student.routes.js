import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { fileURLToPath } from 'node:url';

export const studentRouter = Router();

const pdfName = 'introduction-sql.pdf';
const pdfRoute = `/courses/${pdfName}`;
const pdfDirectory = fileURLToPath(
  new URL('../../../../assets/student/', import.meta.url),
);

studentRouter.get('/courses', (_request, response) => {
  response.json([
    {
      title: 'Introduction aux bases de données',
      module: 'Bases de données',
      pdfPath: `/api/student${pdfRoute}`,
    },
  ]);
});

studentRouter.get(pdfRoute, (_request, response) => {
  response.sendFile(pdfName, { root: pdfDirectory });
});

const grades = [
  { module: 'Bases de données', score: 15 },
  { module: 'Développement mobile', score: 16 },
  { module: 'Réseaux informatiques', score: 12.5 },
];

const absences = [
  {
    module: 'Bases de données',
    date: '12 novembre 2026',
    isJustified: true,
  },
  {
    module: 'Réseaux informatiques',
    date: '5 novembre 2026',
    isJustified: false,
  },
];

const timetable = [
  {
    course: 'Bases de données',
    day: 'Lundi',
    startTime: '10 h 30',
    endTime: '12 h 00',
    room: 'Salle B12',
  },
  {
    course: 'Développement mobile',
    day: 'Lundi',
    startTime: '14 h 00',
    endTime: '15 h 30',
    room: 'Salle A04',
  },
  {
    course: 'Réseaux informatiques',
    day: 'Mardi',
    startTime: '09 h 00',
    endTime: '10 h 30',
    room: 'Salle C03',
  },
  {
    course: 'Algorithmique',
    day: 'Jeudi',
    startTime: '11 h 00',
    endTime: '12 h 30',
    room: 'Salle B08',
  },
];

studentRouter.get('/grades', (_request, response) => {
  response.json(grades);
});

studentRouter.get('/absences', (_request, response) => {
  response.json(absences);
});

studentRouter.get('/timetable', (_request, response) => {
  response.json(timetable);
});

const attestationTypes = new Set([
  'Attestation de scolarité',
  'Attestation de réussite',
]);
const attestationRequests = [];

studentRouter.get('/attestations', (_request, response) => {
  response.json(attestationRequests);
});

studentRouter.post('/attestations', (request, response) => {
  const type = request.body?.type;

  if (!attestationTypes.has(type)) {
    return response.status(400).json({
      error: 'Type d’attestation invalide.',
    });
  }

  const attestation = {
    id: randomUUID(),
    type,
    requestedAt: new Date().toISOString(),
    status: 'pending',
  };

  attestationRequests.unshift(attestation);
  return response.status(201).json(attestation);
});
