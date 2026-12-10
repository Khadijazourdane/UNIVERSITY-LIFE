const apiPath = /^(?:\/api(?:\/|$)|\/health$)/;
const pushInstallationPath = /^\/api\/push\/installations\/[^/]+\/?$/;
const backendDomains = ['.onrender.com', '.alwaysdata.net', '.trycloudflare.com'];

function origin(value, domains) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !domains.some((domain) => url.hostname.endsWith(domain))
      || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Invalid deployment origin');
  }
  return url;
}

export default {
  async fetch(request, env) {
    const source = new URL(request.url);
    const api = apiPath.test(source.pathname);
    const headers = new Headers(request.headers);
    const clientIp = headers.get('CF-Connecting-IP');
    for (const name of ['host', 'x-ul-gateway', 'x-ul-client-ip', 'forwarded',
      'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'cf-connecting-ip']) {
      headers.delete(name);
    }
    if (!api) {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
      headers.delete('cookie');
      headers.delete('authorization');
      headers.delete('x-session-transport');
    } else {
      if (!clientIp || !/^[a-f\d]{64}$/i.test(env.GATEWAY_TOKEN ?? '')) {
        return new Response(null, { status: 503 });
      }
      headers.set('X-UL-Gateway', env.GATEWAY_TOKEN);
      headers.set('X-UL-Client-IP', clientIp);
    }
    try {
      if (!api && env.ASSETS) return await env.ASSETS.fetch(new Request(request, { headers }));
      const target = api ? origin(env.BACKEND_ORIGIN ?? env.RENDER_ORIGIN, backendDomains)
        : origin(env.FIREBASE_HOSTING_ORIGIN, ['.web.app']);
      target.pathname = source.pathname;
      target.search = source.search;
      const upstream = await fetch(target, {
        method: request.method, headers, body: request.body, redirect: 'manual',
        ...(api && { cache: 'no-store' }),
      });
      if (upstream.status >= 300 && upstream.status < 400 && upstream.status !== 304) {
        return new Response(null, { status: 502 });
      }
      const response = new Response(upstream.body, upstream);
      if (api) {
        // A proxy transformation can weaken the ETag that Push uses for If-Match.
        response.headers.set('Cache-Control', pushInstallationPath.test(source.pathname) ? 'no-store, no-transform' : 'no-store');
      } else {
        response.headers.delete('Set-Cookie');
      }
      return response;
    } catch {
      return new Response('Service temporairement indisponible.', {
        status: 503, headers: { 'Cache-Control': 'no-store' },
      });
    }
  },
};
