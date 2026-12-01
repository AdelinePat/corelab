import type { Pool } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import { findStudentsOfReleasedLessons } from "./notification-repository";
import type { NotificationHub } from "./notification-hub";
import { toLessonAvailableNotification } from "./notification-messages";
import { emailNotification } from "./notification-email";
import type { MailContext } from "../mail/mailer";

export const RELEASE_CHECK_INTERVAL_MS = 60_000; // a lesson is announced at most 1 minute late

// RAM-22: warn the students of every lesson opened between from and to:
// in the app for the connected ones, and by email for everybody when a mailer is given
// (the email matters most for the students who are not connected).
// Returns how many messages were sent in the app.
export async function notifyReleasedLessons(
    db: Queryable,
    hub: NotificationHub,
    from: Date,
    to: Date,
    mail?: MailContext,
): Promise<number> {
    const recipients = await findStudentsOfReleasedLessons(db, from, to);

    let sent = 0;
    for (const recipient of recipients) {
        const notification = toLessonAvailableNotification(recipient);
        sent += hub.sendToUser(recipient.userId, notification);
        if (mail) await emailNotification(db, mail, recipient.userId, notification); // never throws
    }
    return sent;
}

// Checks every minute which lessons opened since the last check.
// Started by server.ts (not by buildApp, so the tests never start it).
// Returns the function that stops it.
export function startLessonReleaseNotifier(
    pool: Pool,
    hub: NotificationHub,
    intervalMs = RELEASE_CHECK_INTERVAL_MS,
    mail?: MailContext,
): () => void {
    let lastCheck = new Date(); // lessons opened while the server was off are not announced
    let running = false;

    const timer = setInterval(async () => {
        if (running) return; // a slow check is never run twice at the same time
        running = true;
        const now = new Date();
        try {
            await notifyReleasedLessons(pool, hub, lastCheck, now, mail);
            lastCheck = now; // only after a success: a failed window is checked again next time
        } catch (error) {
            console.error("lesson release check failed", error);
        } finally {
            running = false;
        }
    }, intervalMs);

    return () => clearInterval(timer);
}
