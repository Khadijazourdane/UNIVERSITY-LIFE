import nodemailer from 'nodemailer';

const subject = 'Réinitialisation du mot de passe University Life';
const message = (url) => `Ouvrez ce lien pour choisir un nouveau mot de passe. Il expire après 15 minutes.\n\n${url}\n\nUne nouvelle demande rend ce lien caduc. Si vous n’avez pas demandé cette réinitialisation, ignorez ce message.`;

export function createBrevoPasswordRecoveryMailer({ apiKey, from, send = fetch }) {
  return {
    async sendPasswordRecovery({ to, url }) {
      const response = await send('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { 'api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: { name: 'University Life', email: from },
          to: [{ email: to }], subject, textContent: message(url),
        }),
      });
      await response.body?.cancel().catch(() => {});
      if (response.status !== 201) throw new Error('Message de récupération refusé.');
    },
  };
}

export function createSmtpPasswordRecoveryMailer({ host, port, user, password, from }) {
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    tls: { rejectUnauthorized: true },
    auth: { user, pass: password },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
    logger: false,
    debug: false,
  });

  return {
    async sendPasswordRecovery({ to, url }) {
      const result = await transporter.sendMail({
        from: { name: 'University Life', address: from },
        to: { address: to },
        subject,
        text: message(url),
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      if (result.accepted?.length !== 1) throw new Error('Message de récupération refusé.');
    },
  };
}
