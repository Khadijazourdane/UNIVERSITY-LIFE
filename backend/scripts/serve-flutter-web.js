import { readFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { fileURLToPath } from 'node:url';
import express from 'express';

const port = Number(process.env.WEB_PORT ?? 8457);
const { TLS_CERT_FILE, TLS_KEY_FILE } = process.env;
if (!Number.isInteger(port) || port < 1 || port > 65535 || !TLS_CERT_FILE || !TLS_KEY_FILE) {
  throw new Error('Renseignez WEB_PORT, TLS_CERT_FILE et TLS_KEY_FILE.');
}
const [cert, key] = await Promise.all([readFile(TLS_CERT_FILE), readFile(TLS_KEY_FILE)]);
const app = express();
app.use(express.static(fileURLToPath(new URL('../../build/web/', import.meta.url)), { dotfiles: 'deny' }));
createServer({ cert, key }, app).listen(port, '127.0.0.1', () => {
  console.log(`Flutter Web HTTPS sur localhost:${port}.`);
});
