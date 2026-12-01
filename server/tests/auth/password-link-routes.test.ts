import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import { setPasswordWithLink } from "../../src/auth/auth-service";
import { requestPasswordReset, resendPasswordLink } from "../../src/auth/password-link-service";
import { InvalidPasswordTokenError, MailNotSentError, WeakPasswordError } from "../../src/auth/auth-error";
import { PasswordTokenPurpose } from "../../src/auth/password-token-types";
import { UsersDoesNotExistError } from "../../src/users/user-error";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import { FakeMailer } from "../helpers/fake-mailer";

vi.mock("../../src/auth/auth-service", () => ({
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
    changePassword: vi.fn(),
    setPasswordWithLink: vi.fn(),
}));
vi.mock("../../src/auth/password-link-service", () => ({
    sendPasswordLink: vi.fn(),
    requestPasswordReset: vi.fn(),
    resendPasswordLink: vi.fn(),
}));

const CONFIG = { jwt: { secret: "abcdefghijklmnopqrstuvwxyz1234567890" } };
const TOKEN = "b".repeat(64);
const STRONG = "Correct-Horse-42!";

const SESSION = {
    accessToken: "access-token",
    refreshToken: "refresh-token",
    user: {
        id: 7,
        firstname: "Ada",
        lastname: "Lovelace",
        email: "ada@example.com",
        role: Role.Student,
        mustChangePassword: false,
    },
};

let app: ReturnType<typeof buildApp>;
let mail: ReturnType<FakeMailer["context"]>;
let adminToken: string;
let studentToken: string;

beforeEach(async () => {
    vi.clearAllMocks();
    mail = new FakeMailer().context();
    app = buildApp({} as Pool, {} as Db, CONFIG, false, mail);
    await app.ready();
    adminToken = app.jwt.sign({ sub: "1", role: Role.Admin, mustChangePassword: false });
    studentToken = app.jwt.sign({ sub: "2", role: Role.Student, mustChangePassword: false });
});

afterEach(async () => {
    await app.close();
});

function post(url: string, body?: object, jwt?: string) {
    return app.inject({
        method: "POST",
        url,
        headers: jwt ? { authorization: `Bearer ${jwt}` } : {},
        ...(body && { payload: body }),
    });
}

describe("POST /api/auth/set-password", () => {
    it("should answer 200 like a login: the session in the body, the refresh token in a cookie", async () => {
        // Arrange
        vi.mocked(setPasswordWithLink).mockResolvedValue(SESSION);

        // Act
        const response = await post("/api/auth/set-password", { token: TOKEN, newPassword: STRONG });

        // Assert
        expect(setPasswordWithLink).toHaveBeenCalledWith(expect.anything(), expect.any(Function), TOKEN, STRONG);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({ accessToken: "access-token", user: SESSION.user });
        const cookie = response.cookies.find((c) => c.name === "refreshToken");
        expect(cookie?.value).toBe("refresh-token");
        expect(cookie?.httpOnly).toBe(true);
    });

    it("should need no access token: the link proves who it is", async () => {
        // Arrange
        vi.mocked(setPasswordWithLink).mockResolvedValue(SESSION);

        // Act & Assert
        expect((await post("/api/auth/set-password", { token: TOKEN, newPassword: STRONG })).statusCode).toBe(200);
    });

    it.each([
        [{ token: "not-hex", newPassword: STRONG }],
        [{ token: TOKEN.slice(1), newPassword: STRONG }],
        [{ token: TOKEN }],
        [{ token: TOKEN, newPassword: STRONG, other: 1 }],
    ])("should answer 400 for the body %j", async (body) => {
        // Act
        const response = await post("/api/auth/set-password", body);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(setPasswordWithLink).not.toHaveBeenCalled();
    });

    it("should answer 422 with the same message for an unknown, used or expired link", async () => {
        // Arrange
        vi.mocked(setPasswordWithLink).mockRejectedValue(new InvalidPasswordTokenError());

        // Act
        const response = await post("/api/auth/set-password", { token: TOKEN, newPassword: STRONG });

        // Assert
        expect(response.statusCode).toBe(422);
        expect(response.json().message).toBe("This link is invalid or has expired. Ask for a new one.");
        expect(response.cookies).toHaveLength(0);
    });

    it("should answer 422 with the rules when the password is too weak", async () => {
        // Arrange
        vi.mocked(setPasswordWithLink).mockRejectedValue(
            new WeakPasswordError(undefined, { details: ["at least 12 characters"] }),
        );

        // Act
        const response = await post("/api/auth/set-password", { token: TOKEN, newPassword: "short" });

        // Assert
        expect(response.statusCode).toBe(422);
        expect(response.json().details).toEqual(["at least 12 characters"]);
    });
});

describe("POST /api/auth/forgot-password", () => {
    it.each([["ada@example.com"], ["nobody@example.com"]])(
        "should answer 204 for %s, whether the account exists or not",
        async (email) => {
            // Arrange
            vi.mocked(requestPasswordReset).mockResolvedValue(undefined);

            // Act
            const response = await post("/api/auth/forgot-password", { email });

            // Assert
            expect(requestPasswordReset).toHaveBeenCalledWith(expect.anything(), mail, email);
            expect(response.statusCode).toBe(204);
            expect(response.body).toBe("");
        },
    );

    it("should answer 400 for something that is not an email", async () => {
        expect((await post("/api/auth/forgot-password", { email: "nope" })).statusCode).toBe(400);
        expect(requestPasswordReset).not.toHaveBeenCalled();
    });
});

describe("POST /api/users/:userId/resend-invite", () => {
    it("should answer 200 with the kind of link that was sent", async () => {
        // Arrange
        vi.mocked(resendPasswordLink).mockResolvedValue(PasswordTokenPurpose.Invite);

        // Act
        const response = await post("/api/users/7/resend-invite", undefined, adminToken);

        // Assert
        expect(resendPasswordLink).toHaveBeenCalledWith(expect.anything(), mail, 7);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({ purpose: "invite" });
    });

    it("should answer 404 for an unknown or archived user", async () => {
        // Arrange
        vi.mocked(resendPasswordLink).mockRejectedValue(new UsersDoesNotExistError(new Set([999])));

        // Act & Assert
        expect((await post("/api/users/999/resend-invite", undefined, adminToken)).statusCode).toBe(404);
    });

    it("should answer 502 when the email could not be sent: never a silent success", async () => {
        // Arrange
        vi.mocked(resendPasswordLink).mockRejectedValue(new MailNotSentError());

        // Act
        const response = await post("/api/users/7/resend-invite", undefined, adminToken);

        // Assert
        expect(response.statusCode).toBe(502);
        expect(response.json().code).toBe(ErrorCode.MailNotSent);
    });

    it("should answer 400 for an id that is not a number", async () => {
        expect((await post("/api/users/abc/resend-invite", undefined, adminToken)).statusCode).toBe(400);
    });

    it("should answer 401 without a token and 403 to a student", async () => {
        expect((await post("/api/users/7/resend-invite")).statusCode).toBe(401);
        expect((await post("/api/users/7/resend-invite", undefined, studentToken)).statusCode).toBe(403);
        expect(resendPasswordLink).not.toHaveBeenCalled();
    });
});
