import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';

import { createApp } from './app.js';
import { loadAuthConfig, loadConfig, loadRecoveryConfig } from './config/env.js';
import { createPool } from './db/pool.js';
import { createArgon2PasswordService } from './modules/auth/auth.password.js';
import { createPostgresAuthRepository } from './modules/auth/auth.repository.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createSessionStore } from './modules/auth/auth.session-store.js';
import { createPostgresPasswordRecoveryRepository } from './modules/auth/password-recovery.repository.js';
import { createPasswordRecoveryService } from './modules/auth/password-recovery.service.js';
import { createBrevoPasswordRecoveryMailer, createSmtpPasswordRecoveryMailer } from './modules/auth/password-recovery.mailer.js';
import { createTeacherRepository } from './modules/teacher/teacher.repository.js';
import { createAdminRepository } from './modules/admin/admin.repository.js';
import { createAdminPlanningRouter } from './modules/admin/admin-planning.js';
import { createStudentRepository } from './modules/student/student.repository.js';
import { createAdminAttestationsRepository } from './modules/admin/admin-attestations.repository.js';
import { createPushRepository } from './modules/push/push.repository.js';
import { createFirebaseMessaging, createPushSender } from './modules/push/push.sender.js';
import { createBusinessNotifications } from './modules/push/business-notifications.js';
import { loadPrivateCourseStorage } from './modules/files/private-course-storage.js';

async function createListener(app, tls) {
  if (!tls) return createServer(app);
  try {
    const [key, cert] = await Promise.all([readFile(tls.keyFile), readFile(tls.certFile)]);
    return createHttpsServer({ key, cert }, app);
  } catch {
    throw new Error('Le certificat et la clé TLS doivent être valides et lisibles.');
  }
}

async function startServer() {
  const { http, corsOrigins, postgres } = loadConfig();
  const { ttlMs, webOrigins, trustProxyIp, tls, gateway } = loadAuthConfig();
  const recovery = loadRecoveryConfig();
  const courseStorage = loadPrivateCourseStorage();
  if (recovery && !webOrigins.includes(recovery.webOrigin)) {
    throw new Error('AUTH_RECOVERY_WEB_ORIGIN doit être incluse dans AUTH_WEB_ORIGINS.');
  }
  const pool = postgres ? createPool(postgres) : null;
  let server;

  try {
    const passwords = pool ? await createArgon2PasswordService() : undefined;
    const sessions = createSessionStore({ ttlMs });
    const authService = pool
      ? createAuthService({ repository: createPostgresAuthRepository(pool), passwords, sessions })
      : undefined;
    let recoveryService;
    if (pool && recovery) {
      const repository = createPostgresPasswordRecoveryRepository(pool);
      try {
        await repository.verifySchema();
        recoveryService = createPasswordRecoveryService({
          repository,
          mailer: recovery.brevo
            ? createBrevoPasswordRecoveryMailer(recovery.brevo)
            : createSmtpPasswordRecoveryMailer(recovery.smtp),
          webOrigin: recovery.webOrigin, passwords, sessions,
        });
      } catch {
        console.error('Récupération Auth indisponible. Vérifiez le schéma PostgreSQL EF-06 et ses droits.');
      }
    }
    let pushRepository;
    let messaging;
    const pushRevisionKey = process.env.PUSH_REVISION_KEY;
    if (pool && pushRevisionKey) {
      try {
        if (!/^[\da-f]{64}$/i.test(pushRevisionKey)) throw new Error();
        const repository = createPushRepository(pool, Buffer.from(pushRevisionKey, 'hex'));
        await repository.verifySchema();
        pushRepository = repository;
      } catch {
        console.warn('Push indisponible. Vérifiez la configuration de révision et le schéma EF-38.');
      }
    }
    if (pushRepository && process.env.FIREBASE_PROJECT_ID) {
      try {
        messaging = createFirebaseMessaging(process.env.FIREBASE_PROJECT_ID);
      } catch {
        console.warn('Expéditeur Firebase indisponible.');
      }
    }
    const pushSender = createPushSender({ repository: pushRepository, messaging });
    const businessNotifications = pool ? createBusinessNotifications({
      pool, pushSender,
      reportFailures: (count) => console.warn(`Notifications push non remises : ${count} destinataire(s).`),
    }) : undefined;
    server = await createListener(createApp({
      corsOrigins,
      webOrigins,
      authService,
      passwords,
      recoveryService,
      teacherRepository: pool ? createTeacherRepository(pool, businessNotifications) : undefined,
      adminRepository: pool ? createAdminRepository(pool) : undefined,
      adminPlanningRouter: pool ? createAdminPlanningRouter({ pool, businessNotifications }) : undefined,
      adminAttestationsRepository: pool ? createAdminAttestationsRepository(pool, businessNotifications) : undefined,
      studentRepository: pool ? createStudentRepository(pool) : undefined,
      trustProxyIp,
      gateway,
      courseStorage,
      pushRepository,
      pushSender,
      businessNotifications,
    }), tls);
    try {
      const listening = once(server, 'listening');
      server.listen(http.port, http.host);
      await listening;
    } catch (error) {
      throw new Error(`Écoute impossible (${error.code ?? 'erreur inconnue'}).`);
    }
  } catch (error) {
    await pool?.end();
    throw error;
  }

  let stopping = false;
  async function stopServer() {
    if (stopping) {
      return;
    }
    stopping = true;

    try {
      const closed = once(server, 'close');
      server.close();
      await closed;
    } finally {
      await pool?.end();
    }
  }

  function handleStopSignal() {
    stopServer().catch(() => {
      console.error('Impossible de terminer proprement le backend.');
      process.exitCode = 1;
    });
  }

  process.on('SIGINT', handleStopSignal);
  process.on('SIGTERM', handleStopSignal);
  console.log(`Serveur ${tls ? 'HTTPS' : 'HTTP'} démarré sur ${http.host}, port ${http.port}.`);
}

startServer().catch((error) => {
  console.error(`Démarrage impossible. ${error.message}`);
  process.exitCode = 1;
});
