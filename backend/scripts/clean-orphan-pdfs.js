import { loadPostgresConfig } from '../src/config/env.js';
import { createPool } from '../src/db/pool.js';
import { createTeacherRepository } from '../src/modules/teacher/teacher.repository.js';
import {
  courseUploadDirectory,
  findOrphanFiles,
  removeCourseFile,
} from '../src/modules/teacher/course-files.js';

const dryRun = process.argv.includes('--dry-run');
const ageArgument = process.argv.find((arg) => arg.startsWith('--min-age-minutes='));
const minutes = ageArgument ? Number(ageArgument.split('=')[1]) : 60;

if (!Number.isFinite(minutes) || minutes < 0) {
  console.error('--min-age-minutes doit être un nombre positif.');
  process.exit(1);
}

const config = loadPostgresConfig();
if (!config) {
  console.error('Renseignez PGDATABASE, PGUSER et PGPASSWORD dans backend/.env.');
  process.exit(1);
}

const pool = createPool(config);

try {
  const referenced = await createTeacherRepository(pool).listCourseFiles();
  const orphans = await findOrphanFiles({ referenced, minAgeMs: minutes * 60 * 1000 });

  if (orphans.length === 0) {
    console.log('Aucun PDF orphelin dans', courseUploadDirectory);
  }

  for (const name of orphans) {
    if (dryRun) {
      console.log(`[simulation] ${name}`);
    } else {
      await removeCourseFile(name);
      console.log(`Supprimé : ${name}`);
    }
  }

  if (orphans.length > 0) {
    console.log(`${orphans.length} fichier(s) ${dryRun ? 'à supprimer' : 'supprimé(s)'}.`);
  }
} catch {
  console.error('Échec du nettoyage des PDF orphelins.');
  process.exitCode = 1;
} finally {
  await pool.end();
}