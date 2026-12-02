import type { MailContext, MailMessage, Mailer } from "../../src/mail/mailer";

export const TEST_APP_BASE_URL = "http://app.test";

// A mailer for the tests: it keeps the messages instead of sending them,
// and can be told to fail like an unreachable mail server.
export class FakeMailer implements Mailer {
    readonly sent: MailMessage[] = [];
    private failure: Error | null = null;

    failWith(error = new Error("SMTP server unreachable")): void {
        this.failure = error;
    }

    async send(message: MailMessage): Promise<void> {
        if (this.failure) throw this.failure;
        this.sent.push(message);
    }

    context(): MailContext {
        return { mailer: this, appBaseUrl: TEST_APP_BASE_URL };
    }
}

// the raw token of a link found in an email ("…/set-password#token=<64 hex>")
export function tokenFromEmail(message: MailMessage): string {
    const match = /#token=([a-f0-9]{64})/.exec(message.text);
    if (!match) throw new Error("no set-password link in this email");
    return match[1];
}
