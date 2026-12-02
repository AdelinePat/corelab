import type { Pool } from "mysql2/promise";
import { findUserById, findUserForLoginByEmail } from "../users/user-repository";
import { UsersDoesNotExistError } from "../users/user-error";
import type { MailContext, MailMessage } from "../mail/mailer";
import {
    insertPasswordToken,
    invalidatePasswordTokensOfUser,
} from "./password-token-repository";
import { InviteStatus, PasswordTokenPurpose } from "./password-token-types";
import { INVITE_TOKEN_TTL_MS, RESET_TOKEN_TTL_MS, SET_PASSWORD_PATH } from "./auth-constants";
import { MailNotSentError } from "./auth-error";
import { generateRawToken, hashToken } from "./token-hash";

const TTL_MS: Record<PasswordTokenPurpose, number> = {
    [PasswordTokenPurpose.Invite]: INVITE_TOKEN_TTL_MS,
    [PasswordTokenPurpose.Reset]: RESET_TOKEN_TTL_MS,
};

const TTL_TEXT: Record<PasswordTokenPurpose, string> = {
    [PasswordTokenPurpose.Invite]: "7 days",
    [PasswordTokenPurpose.Reset]: "1 hour",
};

// THE place where the link is built. The token is in the fragment (#): browsers never send
// the fragment to a server, so it does not end up in access logs or Referer headers.
export function buildSetPasswordLink(appBaseUrl: string, rawToken: string): string {
    return `${appBaseUrl}${SET_PASSWORD_PATH}#token=${rawToken}`;
}

function escapeHtml(text: string): string {
    return text
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

// the email itself, in plain text and in HTML
export function buildPasswordEmail(
    firstname: string,
    purpose: PasswordTokenPurpose,
    link: string,
): Omit<MailMessage, "to"> {
    const invite = purpose === PasswordTokenPurpose.Invite;
    const subject = invite ? "Welcome to Corelab: choose your password" : "Corelab: choose a new password";
    const intro = invite
        ? "An account was created for you on Corelab. Choose your password with this link:"
        : "Someone asked for a new password for your Corelab account. Choose it with this link:";
    const validity = `The link works only once, for ${TTL_TEXT[purpose]}.`;
    const ignore = invite
        ? "If you were not expecting this email, you can ignore it."
        : "If you did not ask for it, ignore this email: your password does not change.";

    const text = `Hello ${firstname},\n\n${intro}\n${link}\n\n${validity}\n${ignore}\n`;
    const html =
        `<p>Hello ${escapeHtml(firstname)},</p>` +
        `<p>${intro}</p>` +
        `<p><a href="${escapeHtml(link)}">${invite ? "Choose my password" : "Choose a new password"}</a></p>` +
        `<p>${validity}<br>${ignore}</p>`;

    return { subject, text, html };
}

// a new link for the user: the old unused ones stop working, the new one is stored hashed
async function createPasswordToken(
    pool: Pool,
    userId: number,
    purpose: PasswordTokenPurpose,
): Promise<string> {
    const now = new Date();
    const raw = generateRawToken();
    await invalidatePasswordTokensOfUser(pool, userId, now);
    await insertPasswordToken(pool, {
        userId,
        tokenHash: hashToken(raw),
        purpose,
        expiresAt: new Date(now.getTime() + TTL_MS[purpose]),
    });
    return raw; // only in the email, never stored, logged or returned by the API
}

// Creates a link and emails it. Never throws: a mail problem must not break the caller
// (the import goes on); the caller gets "failed" and decides what to tell.
export async function sendPasswordLink(
    pool: Pool,
    mail: MailContext,
    userId: number,
    purpose: PasswordTokenPurpose,
): Promise<InviteStatus> {
    try {
        const user = await findUserById(pool, userId);
        if (!user) return InviteStatus.Failed;

        const raw = await createPasswordToken(pool, userId, purpose);
        const link = buildSetPasswordLink(mail.appBaseUrl, raw);
        await mail.mailer.send({ to: user.email, ...buildPasswordEmail(user.firstname, purpose, link) });
        return InviteStatus.Sent;
    } catch (error) {
        // the reason only: never the token or the link
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`Password email (${purpose}) not sent to user ${userId}: ${reason}`);
        return InviteStatus.Failed;
    }
}

// "Forgot password": the same answer whether the email exists or not, and the email is
// sent without waiting, so the answer time does not tell either.
export async function requestPasswordReset(pool: Pool, mail: MailContext, email: string): Promise<void> {
    const user = await findUserForLoginByEmail(pool, email);
    if (user) void sendPasswordLink(pool, mail, user.id, PasswordTokenPurpose.Reset);
}

// Admin "send a new link": an invitation if the user never chose a password, a reset otherwise.
// Here a mail failure IS an error: the admin asked for this email explicitly.
export async function resendPasswordLink(
    pool: Pool,
    mail: MailContext,
    userId: number,
): Promise<PasswordTokenPurpose> {
    const user = await findUserById(pool, userId);
    if (!user) throw new UsersDoesNotExistError(new Set([userId]));

    const purpose = user.passwordChangedAt === null ? PasswordTokenPurpose.Invite : PasswordTokenPurpose.Reset;
    const status = await sendPasswordLink(pool, mail, userId, purpose);
    if (status === InviteStatus.Failed) throw new MailNotSentError();
    return purpose;
}
