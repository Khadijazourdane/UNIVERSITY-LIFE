import { AuthError } from '../../middleware/error-handler.js';
import { AuthRepositoryUnavailableError, requireAuthRepository } from './auth.repository.js';
import { fingerprint } from './auth.session-store.js';
import { isAuthRole, validateLogin, validatePasswordChange } from './auth.validation.js';

function passwordChangeRequired({ passwordChangeRequired = false }) {
  if (typeof passwordChangeRequired !== 'boolean') {
    throw new AuthError('AUTH_UNAVAILABLE');
  }
  return passwordChangeRequired;
}

function sessionIdentity(account) {
  const { id_utilisateur, nom, prenom, email, role } = account;
  return {
    user: { id_utilisateur, nom, prenom, email, role },
    ...(passwordChangeRequired(account) ? { passwordChangeRequired: true } : {}),
  };
}

function credentialsFingerprint(account) {
  return fingerprint(JSON.stringify([account.email, account.mot_de_passe]));
}

async function runRepository(operation) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof AuthRepositoryUnavailableError) {
      throw new AuthError('AUTH_UNAVAILABLE');
    }
    throw error;
  }
}

export function createAuthService({ repository, passwords, sessions }) {
  requireAuthRepository(repository);

  async function login(input, previousToken) {
    const { email, password } = validateLogin(input);
    const account = await runRepository(() => repository.findByEmail(email));
    const verified = await passwords.verify(password, account?.mot_de_passe);
    if (!account || !verified || !isAuthRole(account.role)) {
      throw new AuthError('INVALID_CREDENTIALS');
    }

    const latest = await runRepository(() => repository.findById(account.id_utilisateur));
    if (!latest || latest.role !== account.role || credentialsFingerprint(latest) !== credentialsFingerprint(account)) {
      throw new AuthError('INVALID_CREDENTIALS');
    }

    const identity = sessionIdentity(latest);
    const issued = sessions.issue({
      userId: latest.id_utilisateur,
      role: latest.role,
      passwordFingerprint: credentialsFingerprint(latest),
    }, previousToken);

    return { ...identity, ...issued };
  }

  async function resolveSession(token) {
    const session = sessions.get(token);
    if (!session) {
      throw new AuthError('SESSION_INVALID');
    }

    const account = await runRepository(() => repository.findById(session.userId));
    if (sessions.get(token) !== session) {
      throw new AuthError('SESSION_INVALID');
    }
    if (!account || !isAuthRole(account.role) || account.role !== session.role
        || credentialsFingerprint(account) !== session.passwordFingerprint) {
      sessions.revoke(token);
      throw new AuthError('SESSION_INVALID');
    }

    return { account, session };
  }

  async function me(token) {
    const { account, session } = await resolveSession(token);
    return { ...sessionIdentity(account), expiresAt: session.expiresAt };
  }

  async function changePassword(token, input) {
    const { currentPassword, newPassword } = validatePasswordChange(input);
    const { account, session } = await resolveSession(token);
    const required = passwordChangeRequired(account);
    const valid = await passwords.verify(currentPassword, account.mot_de_passe);
    if (!valid) {
      throw new AuthError('CURRENT_PASSWORD_INVALID');
    }

    const newHash = await passwords.hash(newPassword);
    if (sessions.get(token) !== session) {
      throw new AuthError('SESSION_INVALID');
    }

    const updated = await runRepository(() => repository.updatePassword({
      userId: account.id_utilisateur,
      expectedHash: account.mot_de_passe,
      newHash,
      ...(required ? { expectedPasswordChangeRequired: true } : {}),
    }));
    if (!updated) {
      throw new AuthError('PASSWORD_UPDATE_CONFLICT');
    }

    sessions.revokeUser(account.id_utilisateur);
  }

  function logout(token) {
    sessions.revoke(token);
  }

  return { login, me, changePassword, logout, isSessionActive: (token) => Boolean(sessions.get(token)) };
}
