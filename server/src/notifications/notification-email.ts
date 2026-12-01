import { type Queryable } from "../databases/mysql-connection";
import { findUserById } from "../users/user-repository";
import { NO_MAIL, type MailContext, type MailMessage } from "../mail/mailer";
import type { Notification } from "./notification-types";

function escapeHtml(text: string): string {
    return text
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

type EmailParts = { subject: string; lines: string[]; linkText: string; path: string };

// what each notification says, and which page of the app it opens
function partsOf(notification: Notification): EmailParts {
    switch (notification.type) {
        case "lesson.available":
            return {
                subject: `New lesson available: ${notification.title}`,
                lines: [`The lesson "${notification.title}" is now open for you.`],
                linkText: "Open the lesson",
                path: `/courses/${notification.courseId}/lessons/${notification.lessonId}`,
            };
        case "exam.passed":
            return {
                subject: `MCQ passed: ${notification.score}/${notification.maxScore}`,
                lines: [
                    `Well done! You scored ${notification.score}/${notification.maxScore} ` +
                        `(${notification.passThreshold} needed to pass).`,
                    "The next lesson of the course is unlocked.",
                ],
                linkText: "See my grades",
                path: "/grades",
            };
        case "exam.failed":
            return {
                subject: `MCQ result: ${notification.score}/${notification.maxScore}`,
                lines: [
                    `You scored ${notification.score}/${notification.maxScore}, ` +
                        `and ${notification.passThreshold} are needed to pass.`,
                    "Read the lesson again, then try the MCQ once more.",
                ],
                linkText: "See my grades",
                path: "/grades",
            };
    }
}

// the email of a notification: the same news as in the app, with a link to the right page
export function buildNotificationEmail(
    firstname: string,
    notification: Notification,
    appBaseUrl: string,
): Omit<MailMessage, "to"> {
    const { subject, lines, linkText, path } = partsOf(notification);
    const link = `${appBaseUrl}${path}`;

    const text = `Hello ${firstname},\n\n${lines.join("\n")}\n\n${linkText}: ${link}\n`;
    const html =
        `<p>Hello ${escapeHtml(firstname)},</p>` +
        lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("") +
        `<p><a href="${escapeHtml(link)}">${linkText}</a></p>`;

    return { subject, text, html };
}

// Emails one notification to one user. Never throws: the notification in the app
// is the main one, a mail problem is only written in the logs.
export async function emailNotification(
    db: Queryable,
    mail: MailContext,
    userId: number,
    notification: Notification,
): Promise<boolean> {
    if (mail === NO_MAIL) return false; // the app was built without a mailer (tests)
    try {
        const user = await findUserById(db, userId);
        if (!user) return false;
        await mail.mailer.send({
            to: user.email,
            ...buildNotificationEmail(user.firstname, notification, mail.appBaseUrl),
        });
        return true;
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`Notification email (${notification.type}) not sent to user ${userId}: ${reason}`);
        return false;
    }
}
