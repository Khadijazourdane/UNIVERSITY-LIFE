import { open, readdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';


export const courseUploadDirectory = path.resolve('uploads', 'courses');

const SAFE_NAME = /^[A-Za-z0-9._-]+\.pdf$/i;


export function resolveCourseFile(stored, directory = courseUploadDirectory) {
  const name = path.basename(String(stored ?? '').replaceAll('\\', '/'));
  return SAFE_NAME.test(name) ? path.join(directory, name) : null;
}

export function storedCourseName(stored) {
  const resolved = resolveCourseFile(stored, '');
  return resolved ? path.basename(resolved) : null;
}


export async function hasPdfSignature(filePath) {
  let handle;
  try {
    handle = await open(filePath, 'r');
    const buffer = Buffer.alloc(5);
    const { bytesRead } = await handle.read(buffer, 0, 5, 0);
    return bytesRead === 5 && buffer.toString('latin1') === '%PDF-';
  } catch {
    return false;
  } finally {
    await handle?.close();
  }
}

export async function removeCourseFile(stored, directory = courseUploadDirectory) {
  const filePath = resolveCourseFile(stored, directory);
  if (!filePath) return false;
  try {
    await unlink(filePath);
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT') return false;
    throw error;
  }
}


export async function findOrphanFiles({
  referenced,
  directory = courseUploadDirectory,
  minAgeMs = 60 * 60 * 1000,
  now = Date.now(),
}) {
  let entries;
  try {
    entries = await readdir(directory);
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }

  const known = new Set([...referenced].map(storedCourseName).filter(Boolean));
  const orphans = [];

  for (const name of entries) {
    if (!SAFE_NAME.test(name) || known.has(name)) continue;
    const info = await stat(path.join(directory, name));
    if (info.isFile() && now - info.mtimeMs >= minAgeMs) orphans.push(name);
  }
  return orphans;
}