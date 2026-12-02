import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "mysql2/promise";
import {
    buildPasswordEmail,
    buildSetPasswordLink,
    requestPasswordReset,
    resendPasswordLink,
    sendPasswordLink,
} from "../../src/auth/password-link-service";
import { findUserById, findUserForLoginByEmail } from "../../src/users/user-repository";
import {
    insertPasswordToken,
    invalidatePasswordTokensOfUser,
} from "../../src/auth/password-token-repository";
import { InviteStatus, PasswordTokenPurpose } from "../../src/auth/password-token-types";
import { hashToken } from "../../src/auth/token-hash";
import { MailNotSentError } from "../../src/auth/auth-error";
import { UsersDoesNotExistError } from "../../src/users/user-error";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import { FakeMailer, TEST_APP_BASE_URL, tokenFromEmail } from "../helpers/fake-mailer";

vi.mock("../../src/users/user-repository", () => ({
    findUserById: vi.fn(),
    findUserForLoginByEmail: vi.fn(),
}));
vi.mock("../../src/auth/password-token-repository", () => ({
    insertPasswordToken: vi.fn(),
    invalidatePasswordTokensOfUser: vi.fn(),
}));

const pool = {} as Pool;
const NEW_USER = {
    id: 7,
    firstname: "Ada",
    lastname: "Lovelace",
    email: "ada@example.com",
    role: Role.Student,
    passwordChangedAt: null,
};
const ACTIVE_USER = { ...NEW_USER, passwordChangedAt: new Date("2030-01-01T00:00:00Z") };

let mailer: FakeMailer;

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {}); // the failures are logged on purpose
    mailer = new FakeMailer();
    vi.mocked(findUserById).mockResolvedValue(NEW_USER);
});

describe("buildSetPasswordLink", () => {
    it("should put the token in the fragment of the client page", () => {
        expect(buildSetPasswordLink("https://corelab.test", "abc")).toBe("https://corelab.test/set-password#token=abc");
    });
});

describe("buildPasswordEmail", () => {
    it("should greet by first name and give the link and how long it works", () => {
        const email = buildPasswordEmail("Ada", PasswordTokenPurpose.Invite, "https://x.test/set-password#token=t");

        expect(email.subject).toContain("Welcome");
        expect(email.text).toContain("Hello Ada");
        expect(email.text).toContain("https://x.test/set-password#token=t");
        expect(email.text).toContain("7 days");
        expect(email.html).toContain('href="https://x.test/set-password#token=t"');
    });

    it("should say 1 hour for a reset", () => {
        expect(buildPasswordEmail("Ada", PasswordTokenPurpose.Reset, "l").text).toContain("1 hour");
    });

    it("should escape the first name in the HTML", () => {
        expect(buildPasswordEmail("<b>Ada</b>", PasswordTokenPurpose.Invite, "l").html).toContain("&lt;b&gt;Ada&lt;/b&gt;");
    });
});

describe("sendPasswordLink", () => {
    it("should email a link whose token is stored only as a hash", async () => {
        // Act
        const status = await sendPasswordLink(pool, mailer.context(), NEW_USER.id, PasswordTokenPurpose.Invite);

        // Assert
        expect(status).toBe(InviteStatus.Sent);
        expect(mailer.sent).toHaveLength(1);
        expect(mailer.sent[0].to).toBe("ada@example.com");
        expect(mailer.sent[0].text).toContain(`${TEST_APP_BASE_URL}/set-password#token=`);
        const raw = tokenFromEmail(mailer.sent[0]);
        const stored = vi.mocked(insertPasswordToken).mock.calls[0][1];
        expect(stored.tokenHash).toBe(hashToken(raw));
        expect(stored.tokenHash).not.toBe(raw);
        expect(stored.purpose).toBe(PasswordTokenPurpose.Invite);
    });

    it("should make an invitation last 7 days and a reset 1 hour", async () => {
        // Act
        const before = Date.now();
        await sendPasswordLink(pool, mailer.context(), NEW_USER.id, PasswordTokenPurpose.Invite);
        await sendPasswordLink(pool, mailer.context(), NEW_USER.id, PasswordTokenPurpose.Reset);

        // Assert
        const [invite, reset] = vi.mocked(insertPasswordToken).mock.calls.map((call) => call[1]);
        const hour = 60 * 60 * 1000;
        expect(invite.expiresAt.getTime() - before).toBeGreaterThanOrEqual(7 * 24 * hour - 1000);
        expect(invite.expiresAt.getTime() - before).toBeLessThanOrEqual(7 * 24 * hour + 1000);
        expect(reset.expiresAt.getTime() - before).toBeGreaterThanOrEqual(hour - 1000);
        expect(reset.expiresAt.getTime() - before).toBeLessThanOrEqual(hour + 1000);
    });

    it("should stop the previous links of the user before making the new one", async () => {
        // Act
        await sendPasswordLink(pool, mailer.context(), NEW_USER.id, PasswordTokenPurpose.Invite);

        // Assert
        expect(invalidatePasswordTokensOfUser).toHaveBeenCalledWith(pool, NEW_USER.id, expect.any(Date));
        expect(vi.mocked(invalidatePasswordTokensOfUser).mock.invocationCallOrder[0]).toBeLessThan(
            vi.mocked(insertPasswordToken).mock.invocationCallOrder[0],
        );
    });

    it("should answer failed, without throwing, when the mail server fails", async () => {
        // Arrange
        mailer.failWith();

        // Act & Assert
        await expect(
            sendPasswordLink(pool, mailer.context(), NEW_USER.id, PasswordTokenPurpose.Invite),
        ).resolves.toBe(InviteStatus.Failed);
    });

    it("should never write the token or the link in the logs", async () => {
        // Arrange
        mailer.failWith(new Error("boom"));

        // Act
        await sendPasswordLink(pool, mailer.context(), NEW_USER.id, PasswordTokenPurpose.Invite);

        // Assert
        const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
        expect(logged).not.toMatch(/[a-f0-9]{64}/);
        expect(logged).not.toContain("set-password");
    });

    it("should answer failed when the user does not exist", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(null);

        // Act & Assert
        expect(await sendPasswordLink(pool, mailer.context(), 999, PasswordTokenPurpose.Invite)).toBe(InviteStatus.Failed);
        expect(insertPasswordToken).not.toHaveBeenCalled();
    });
});

describe("requestPasswordReset", () => {
    it("should send a reset link when the email is an account", async () => {
        // Arrange
        vi.mocked(findUserForLoginByEmail).mockResolvedValue({ ...ACTIVE_USER, passwordHash: "h" });
        vi.mocked(findUserById).mockResolvedValue(ACTIVE_USER);

        // Act
        await requestPasswordReset(pool, mailer.context(), "ada@example.com");

        // Assert: the email leaves in the background
        await vi.waitFor(() => expect(mailer.sent).toHaveLength(1));
        expect(vi.mocked(insertPasswordToken).mock.calls[0][1].purpose).toBe(PasswordTokenPurpose.Reset);
    });

    it("should do nothing, and not fail, when the email is no account", async () => {
        // Arrange
        vi.mocked(findUserForLoginByEmail).mockResolvedValue(null);

        // Act & Assert
        await expect(requestPasswordReset(pool, mailer.context(), "nobody@example.com")).resolves.toBeUndefined();
        expect(mailer.sent).toHaveLength(0);
    });
});

describe("resendPasswordLink", () => {
    it("should send an invitation to a user who never chose a password", async () => {
        // Act & Assert
        expect(await resendPasswordLink(pool, mailer.context(), NEW_USER.id)).toBe(PasswordTokenPurpose.Invite);
        expect(mailer.sent).toHaveLength(1);
    });

    it("should send a reset link to a user who already has a password", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(ACTIVE_USER);

        // Act & Assert
        expect(await resendPasswordLink(pool, mailer.context(), ACTIVE_USER.id)).toBe(PasswordTokenPurpose.Reset);
    });

    it("should throw UsersDoesNotExistError for an unknown or archived user", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(null);

        // Act & Assert
        await expect(resendPasswordLink(pool, mailer.context(), 999)).rejects.toBeInstanceOf(UsersDoesNotExistError);
    });

    it("should throw MailNotSentError when the email could not leave", async () => {
        // Arrange
        mailer.failWith();

        // Act & Assert
        await expect(resendPasswordLink(pool, mailer.context(), NEW_USER.id)).rejects.toMatchObject({
            code: ErrorCode.MailNotSent,
        });
        await expect(resendPasswordLink(pool, mailer.context(), NEW_USER.id)).rejects.toBeInstanceOf(MailNotSentError);
    });
});
