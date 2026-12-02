// What the rest of the code knows about sending an email. The real one is Nodemailer
// (nodemailer-mailer.ts); the tests use a fake that only records the messages.
export type MailMessage = {
    to: string;
    subject: string;
    text: string; // for mail clients without HTML
    html: string;
};

export interface Mailer {
    send(message: MailMessage): Promise<void>; // rejects when the email could not be handed over
}

// What the password emails need: a way to send, and where the links point.
export type MailContext = {
    readonly mailer: Mailer;
    readonly appBaseUrl: string;
};

// Used when the app is built without mail (tests that don't send emails):
// every send fails, so a forgotten mailer is never a silent success.
export const NO_MAIL: MailContext = {
    mailer: {
        send: () => Promise.reject(new Error("No mailer configured")),
    },
    appBaseUrl: "http://localhost",
};
