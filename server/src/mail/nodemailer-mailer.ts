import nodemailer from 'nodemailer';
import type { MailConfig } from './mail-config';
import type { Mailer } from './mailer';

// The real mailer: SMTP with Nodemailer. Mailpit (no login) and Brevo (login + STARTTLS)
// are both only a matter of config.
export function createNodemailerMailer(config: MailConfig): Mailer {
    const transport = nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        ...(config.user && config.password
            ? { auth: { user: config.user, pass: config.password } }
            : {}),
    });

    return {
        async send(message) {
            await transport.sendMail({ from: config.from, ...message });
        },
    };
}
