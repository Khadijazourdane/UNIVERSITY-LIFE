import nodemailer from 'nodemailer';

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
        subject: 'Réinitialisation du mot de passe University Life',
        text: `Ouvrez ce lien pour choisir un nouveau mot de passe. Il expire après 15 minutes.\n\n${url}\n\nUne nouvelle demande rend ce lien caduc. Si vous n’avez pas demandé cette réinitialisation, ignorez ce message.`,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      if (result.accepted?.length !== 1) throw new Error('Message de récupération refusé.');
    },
  };
}
