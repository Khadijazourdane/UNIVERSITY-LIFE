import { isIP } from 'node:net';

function readPort(value, name) {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error(`${name} doit être un entier compris entre 1 et 65535.`);
  }
  return port;
}

function readHost(value, name) {
  const host = value.trim();
  if (!host) {
    throw new Error(`${name} doit contenir une adresse ou un nom d’hôte.`);
  }
  return host;
}

function readCorsOrigins(value, name = 'CORS_ORIGINS') {
  const entries = value.split(',').map((entry) => entry.trim()).filter(Boolean);
  return entries.map((entry) => {
    const url = URL.parse(entry);
    if (!url || !/^https?:\/\/[^/?#@%*\s\\]+\/?$/i.test(entry)) {
      throw new Error(`${name} doit contenir des origines HTTP(S) explicites séparées par des virgules.`);
    }
    return url.origin;
  });
}

export function loadPostgresConfig(env = process.env) {
  const credentials = {
    PGDATABASE: env.PGDATABASE?.trim() ?? '',
    PGUSER: env.PGUSER?.trim() ?? '',
    PGPASSWORD: env.PGPASSWORD ?? '',
  };
  const names = Object.keys(credentials);
  const missing = names.filter((name) => !credentials[name]);
  if (missing.length === names.length) {
    return null;
  }
  if (missing.length > 0) {
    throw new Error(`La configuration PostgreSQL requiert ${missing.join(', ')}.`);
  }

  const host = readHost(env.PGHOST ?? 'localhost', 'PGHOST');
  const sslMode = env.PGSSLMODE?.trim();
  const channelBinding = env.PGCHANNELBINDING?.trim();
  if (sslMode && !['disable', 'verify-full'].includes(sslMode)) {
    throw new Error('PGSSLMODE doit valoir disable ou verify-full.');
  }
  if (isNeonHost(host) && sslMode !== 'verify-full') {
    throw new Error('Le profil PostgreSQL Neon exige PGSSLMODE=verify-full.');
  }
  if (channelBinding && !['disable', 'prefer'].includes(channelBinding)) {
    throw new Error('Le pilote Node accepte PGCHANNELBINDING=disable ou prefer. Utilisez psql pour require.');
  }
  if (channelBinding === 'prefer' && sslMode !== 'verify-full') {
    throw new Error('PGCHANNELBINDING=prefer exige PGSSLMODE=verify-full.');
  }
  return {
    host,
    port: readPort(env.PGPORT ?? '5432', 'PGPORT'),
    database: credentials.PGDATABASE,
    user: credentials.PGUSER,
    password: credentials.PGPASSWORD,
    ...(sslMode === 'verify-full' && { ssl: { rejectUnauthorized: true } }),
    ...(sslMode === 'disable' && { ssl: false }),
    ...(channelBinding === 'prefer' && { enableChannelBinding: true }),
  };
}

export function isLocalPostgres(config) {
  return ['localhost', '127.0.0.1', '::1'].includes(config?.host?.toLowerCase());
}

export function isNeonHost(host) {
  return host.toLowerCase().replace(/\.$/, '').endsWith('.neon.tech');
}

export function loadConfig(env = process.env) {
  const postgres = loadPostgresConfig(env);
  if (postgres && isNeonHost(postgres.host) && postgres.user.endsWith('_owner')) {
    throw new Error('Utilisez le rôle applicatif dédié pour démarrer Express sur Neon.');
  }
  return {
    http: {
      host: readHost(env.HOST ?? '127.0.0.1', 'HOST'),
      port: readPort(env.PORT ?? '3001', 'PORT'),
    },
    corsOrigins: readCorsOrigins(env.CORS_ORIGINS ?? ''),
    postgres,
  };
}
export function loadAuthConfig(env = process.env) {
  const duration = env.AUTH_SESSION_TTL_SECONDS ?? '28800';
  const ttlSeconds = Number(duration);
  if (!/^\d+$/.test(duration) || ttlSeconds < 1 || ttlSeconds > 2147483647) {
    throw new Error('AUTH_SESSION_TTL_SECONDS doit être un entier entre 1 et 2147483647.');
  }

  const webOrigins = readCorsOrigins(env.AUTH_WEB_ORIGINS ?? '', 'AUTH_WEB_ORIGINS');
  if (webOrigins.some((origin) => !origin.startsWith('https://'))) {
    throw new Error('AUTH_WEB_ORIGINS doit contenir uniquement des origines HTTPS.');
  }

  const trustProxyIp = env.TRUST_PROXY_IP?.trim();
  if (trustProxyIp && !isIP(trustProxyIp)) {
    throw new Error('TRUST_PROXY_IP doit désigner une adresse IP explicite.');
  }

  const keyFile = env.TLS_KEY_FILE?.trim();
  const certFile = env.TLS_CERT_FILE?.trim();
  if (Boolean(keyFile) !== Boolean(certFile)) {
    throw new Error('TLS_KEY_FILE et TLS_CERT_FILE doivent être renseignées ensemble.');
  }

  const token = env.DEPLOYMENT_GATEWAY_TOKEN?.trim();
  const publicOrigin = env.PUBLIC_APP_ORIGIN?.trim();
  let gateway;
  if (token || publicOrigin || env.RENDER === 'true') {
    const [origin] = readCorsOrigins(publicOrigin ?? '', 'PUBLIC_APP_ORIGIN');
    if (!/^[\da-f]{64}$/i.test(token ?? '') || !origin?.startsWith('https://')
        || publicOrigin.includes(',') || !webOrigins.includes(origin) || trustProxyIp || keyFile) {
      throw new Error('Vérifiez le secret de passerelle, l’origine HTTPS et AUTH_WEB_ORIGINS.');
    }
    gateway = { token, origin };
  }

  return {
    ttlMs: ttlSeconds * 1000,
    webOrigins,
    trustProxyIp: trustProxyIp || undefined,
    tls: keyFile ? { keyFile, certFile } : null,
    ...(gateway && { gateway }),
  };
}

export function loadRecoveryConfig(env = process.env) {
  const webOrigin = env.AUTH_RECOVERY_WEB_ORIGIN?.trim();
  if (!webOrigin) return null;
  const [origin] = readCorsOrigins(webOrigin, 'AUTH_RECOVERY_WEB_ORIGIN');
  if (!origin?.startsWith('https://') || webOrigin.includes(',')) {
    throw new Error('AUTH_RECOVERY_WEB_ORIGIN doit désigner une seule origine HTTPS.');
  }

  const mailTransport = env.AUTH_RECOVERY_MAIL_TRANSPORT?.trim() || 'smtp';
  if (mailTransport === 'brevo') {
    const apiKey = env.AUTH_BREVO_API_KEY?.trim();
    const from = env.AUTH_BREVO_FROM?.trim();
    if (!apiKey || !/^[^\s@<>,]+@[^\s@<>,]+$/.test(from ?? '')) {
      throw new Error('La récupération HTTPS exige AUTH_BREVO_API_KEY et AUTH_BREVO_FROM.');
    }
    return { webOrigin: origin, brevo: { apiKey, from } };
  }
  if (mailTransport !== 'smtp') throw new Error('Transports de récupération acceptés : smtp et brevo.');

  const host = env.AUTH_SMTP_HOST?.trim();
  const user = env.AUTH_SMTP_USER?.trim();
  const password = env.AUTH_SMTP_PASSWORD;
  const from = env.AUTH_SMTP_FROM?.trim();
  if (!host || !user || !password || !/^[^\s@<>,]+@[^\s@<>,]+$/.test(from ?? '')) {
    throw new Error('La récupération exige AUTH_SMTP_HOST, AUTH_SMTP_USER, AUTH_SMTP_PASSWORD et AUTH_SMTP_FROM.');
  }
  const port = readPort(env.AUTH_SMTP_PORT || '587', 'AUTH_SMTP_PORT');
  return { webOrigin: origin, smtp: { host, port, user, password, from } };
}
