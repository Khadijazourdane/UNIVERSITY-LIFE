import express from 'express';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../../', import.meta.url));
const build = resolve(process.argv[2] ?? resolve(project, 'build', 'web'));
const [cert, key] = await Promise.all([
  readFile(process.env.TLS_CERT_FILE),
  readFile(process.env.TLS_KEY_FILE),
]);
await readFile(resolve(build, 'index.html'));

const app = express();
app.disable('x-powered-by');
app.use(express.static(build, { dotfiles: 'deny' }));
createServer({ cert, key }, app).listen(8449, '127.0.0.1', () => {
  console.log('Démonstration Web prête sur https://localhost:8449');
});
