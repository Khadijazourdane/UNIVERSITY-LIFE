import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export function loadPrivateCourseStorage(env = process.env, send = fetch) {
  const { SUPABASE_STORAGE_URL: url, SUPABASE_STORAGE_BUCKET: bucket,
    SUPABASE_STORAGE_SERVICE_ROLE: key } = env;
  if (!url && !bucket && !key) {
    if (env.RENDER === 'true') throw new Error('Le stockage privé des PDF est requis sur Render.');
    return undefined;
  }
  if (!/^https:\/\/[a-z\d-]+\.supabase\.co\/?$/.test(url ?? '')
      || !/^[a-z\d][a-z\d_-]{0,62}$/.test(bucket ?? '') || !key?.trim()) {
    throw new Error('Vérifiez l’origine, le compartiment privé et le secret de stockage Supabase.');
  }
  const origin = new URL(url).origin;

  async function object(name, method, { body, range } = {}) {
    if (!/^[a-z\d_.-]+\.pdf$/i.test(name ?? '')) throw new Error('COURSE_NOT_FOUND');
    const access = method === 'GET' || method === 'HEAD' ? '/authenticated' : '';
    try {
      return await send(`${origin}/storage/v1/object${access}/${bucket}/${encodeURIComponent(name)}`, {
        method, body, redirect: 'error', signal: AbortSignal.timeout(30000),
        headers: {
          apikey: key, Authorization: `Bearer ${key}`,
          'Accept-Encoding': 'identity',
          ...(body && { 'Content-Type': 'application/pdf', 'x-upsert': 'false' }),
          ...(range && { Range: range }),
        },
      });
    } catch {
      throw new Error('COURSE_STORAGE_UNAVAILABLE');
    }
  }
  return {
    async store(file) {
      const result = await object(file.filename, 'POST', { body: await readFile(file.path) });
      await result.body?.cancel().catch(() => {});
      if (!result.ok) throw new Error('COURSE_STORAGE_UNAVAILABLE');
    },
    async remove(name) {
      const result = await object(name, 'DELETE');
      await result.body?.cancel().catch(() => {});
      if (!result.ok && result.status !== 404) throw new Error('COURSE_STORAGE_UNAVAILABLE');
    },
    async view(request, response, name) {
      const result = await object(name, request.method, { range: request.get('Range') });
      if (![200, 206, 416].includes(result.status)) {
        await result.body?.cancel().catch(() => {});
        throw new Error(result.status === 404 ? 'COURSE_NOT_FOUND' : 'COURSE_STORAGE_UNAVAILABLE');
      }
      response.status(result.status).type('application/pdf').set('Cache-Control', 'private, no-store');
      for (const header of ['content-length', 'content-range', 'accept-ranges']) {
        const value = result.headers.get(header);
        if (value !== null) response.set(header, value);
      }
      if (!result.body) return response.end();
      return pipeline(Readable.fromWeb(result.body), response);
    },
  };
}
