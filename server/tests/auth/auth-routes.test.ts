import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import { buildApp } from "../../src/app";
import {
    login,
    logout,
    refresh,
    changePassword,
} from "../../src/auth/auth-service";
import type { LoginResult, AuthenticatedUser } from "../../src/auth/auth-types";
import { Role } from "../../src/users/user-types";
import { ErrorCode } from "../../src/errors/error-code";
import { HTTP_STATUS_BY_CODE } from "../../src/errors/error-by-status";
import {
    WrongCurrentPasswordError,
    InvalidRefreshError,
    WrongCredentialsError,
} from "../../src/auth/auth-error";
import type { Db } from "mongodb";

let app: ReturnType<typeof buildApp>;
let token: string;

const CONFIG = {
    server: { host: "localhost", port: 1000 },
    jwt: {
        secret: "abcdefghijklmnopqrstuvwxyz1234567890",
    },
    mysql: {
        host: "host",
        database: "mysql-db",
        user: "mysql-user",
        password: "mysql-password",
    },
    mongo: {
        host: "host",
        database: "mongo-db",
        user: "mongo-user",
        password: "mongo-password",
    },
};

const AUTHENTICATED_USER: AuthenticatedUser = {
    id: 1,
    lastname: "Doe",
    firstname: "John",
    email: "john.doe@email.com",
    role: Role.Student,
    mustChangePassword: false,
};

beforeEach(async () => {
    vi.clearAllMocks();
    app = buildApp({} as Pool, {} as Db, CONFIG, false);
    await app.ready();
    token = app.jwt.sign({
        sub: "1",
        role: Role.Admin,
        mustChangePassword: false,
    });
});

afterEach(async () => {
    await app.close();
});

const BASE_AUTH_PATH = "../../src/auth";

vi.mock(`../../src/auth/auth-service`, () => ({
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
    changePassword: vi.fn(),
}));

describe("POST /api/auth/login", () => {
    it("should answer 200 with the user and set the refresh token cookie when the credentials are valid", async () => {
        // Arrange
        const serviceResult: LoginResult = {
            accessToken: "fake-token",
            refreshToken: "a".repeat(64),
            user: AUTHENTICATED_USER,
        };
        vi.mocked(login).mockResolvedValue(serviceResult);

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/login",
            headers: { "content-type": "application/json" },
            payload: {
                email: AUTHENTICATED_USER.email,
                password: "fake-pawword",
            },
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({
            accessToken: "fake-token",
            user: AUTHENTICATED_USER,
        });
        expect(response.cookies).toEqual([
            expect.objectContaining({
                name: "refreshToken",
                value: serviceResult.refreshToken,
                httpOnly: true,
                path: "/api/auth",
                sameSite: "Strict",
            }),
        ]);
    });

    it("should answer 401 when the credentials are invalid", async () => {
        // Arrange
        vi.mocked(login).mockRejectedValue(new WrongCredentialsError());

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/login",
            payload: { email: "john.doe@email.com", password: "wrong" },
        });

        // Assert
        expect(response.statusCode).toBe(401);
        expect(response.json()).toMatchObject({ code: ErrorCode.Unauthorized });
        expect(response.cookies).toHaveLength(0); // no cookie on failure
    });

    it.each([
        ["not-an-email"],
        ["missing-dot@domain"],
        ["with space@mail.com"],
        [`${"a".repeat(250)}@mail.com`], // longer than 255 characters
    ])("should answer 400 and not call login when the email is %s", async (email) => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/login",
            payload: { email, password: "some-password" },
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(login).not.toHaveBeenCalled();
    });

    it("should answer 400 when the password is missing", async () => {
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/login",
            payload: { email: "john.doe@email.com" },
        });

        expect(response.statusCode).toBe(400);
        expect(login).not.toHaveBeenCalled();
    });
});

describe("POST /api/auth/logout", () => {
    it("should answer 204, delete the token and clear the cookie when a cookie is sent", async () => {
        // Arrange
        const refreshToken = "a".repeat(64);
        vi.mocked(logout).mockResolvedValue(undefined);

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/logout",
            cookies: { refreshToken },
        });

        // Assert
        expect(response.statusCode).toBe(204);
        expect(logout).toHaveBeenCalledWith(expect.anything(), refreshToken);
        expect(response.cookies).toEqual([
            expect.objectContaining({
                name: "refreshToken",
                value: "",
                path: "/api/auth",
            }),
        ]);
    });

    it("should answer 204 and call logout with undefined when no cookie is sent", async () => {
        // Arrange
        vi.mocked(logout).mockResolvedValue(undefined);

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/logout",
        });

        // Assert
        expect(response.statusCode).toBe(204);
        expect(logout).toHaveBeenCalledWith(expect.anything(), undefined);
        expect(response.cookies).toEqual([
            expect.objectContaining({
                name: "refreshToken",
                value: "",
                path: "/api/auth",
            }),
        ]);
    });
});

describe("POST /api/auth/refresh", () => {
    it("should answer 200 with the user and set the new refresh token cookie when the cookie is valid", async () => {
        // Arrange
        const oldRefreshToken = "a".repeat(64);
        const newRefreshToken = "b".repeat(64);
        vi.mocked(refresh).mockResolvedValue({
            accessToken: "new-access-token",
            refreshToken: newRefreshToken,
            user: AUTHENTICATED_USER,
        });

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/refresh",
            cookies: { refreshToken: oldRefreshToken },
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(refresh).toHaveBeenCalledWith(
            expect.anything(), // the pool
            expect.any(Function), // the signToken callback built by the route
            oldRefreshToken, // the cookie value, read by the route
        );
        expect(response.json()).toEqual({
            accessToken: "new-access-token",
            user: AUTHENTICATED_USER,
        });
        expect(response.cookies).toEqual([
            expect.objectContaining({
                name: "refreshToken",
                value: newRefreshToken,
                httpOnly: true,
                path: "/api/auth",
                sameSite: "Strict",
            }),
        ]);
    });

    it("should answer 401 and set no cookie when the refresh token is invalid", async () => {
        // Arrange
        const oldRefreshToken = "a".repeat(64);
        const newRefreshToken = "b".repeat(64);
        vi.mocked(refresh).mockRejectedValue(new InvalidRefreshError());

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/refresh",
            cookies: { refreshToken: oldRefreshToken },
        });

        // Assert
        expect(response.statusCode).toBe(401);
        expect(refresh).toHaveBeenCalledWith(
            expect.anything(), // the pool
            expect.any(Function), // the signToken callback built by the route
            oldRefreshToken, // the cookie value, read by the route
        );
        expect(response.json()).toMatchObject({ code: ErrorCode.Unauthorized });
    });

    it("should call refresh with undefined when no cookie is sent", async () => {
        // Arrange
        vi.mocked(refresh).mockRejectedValue(new InvalidRefreshError());

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/refresh",
        });

        // Assert
        expect(response.statusCode).toBe(401);
        expect(refresh).toHaveBeenCalledWith(
            expect.anything(), // the pool
            expect.any(Function), // the signToken callback built by the route
            undefined, // the cookie value, read by the route
        );
        expect(response.json()).toMatchObject({ code: ErrorCode.Unauthorized });
    });
});

describe("POST /api/auth/change-password", () => {
    it("should return 401 when no access token is given", async () => {
        // Act (no token and no body on purpose: only authenticate can answer 401)
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/change-password",
        });

        // Assert
        expect(response.statusCode).toBe(401);
        expect(changePassword).not.toHaveBeenCalled();
    });

    it("should return 400 when newPassword is missing", async () => {
        // Arrange
        const currentPassword = "old-password";

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/change-password",
            headers: { authorization: `Bearer ${token}` },
            payload: { currentPassword },
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(changePassword).not.toHaveBeenCalled();
    });

    it("should return 200 with an access token and the user, and set the refresh cookie, when the current password is correct", async () => {
        // Arrange
        const newRefreshToken = "b".repeat(64);
        const currentPassword = "old-password";
        const newPassword = "new-password";
        const userAfterChange = {
            ...AUTHENTICATED_USER,
            mustChangePassword: false, // the user has just changed it
        };

        vi.mocked(changePassword).mockResolvedValue({
            accessToken: "new-access-token",
            refreshToken: newRefreshToken,
            user: userAfterChange,
        });

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/change-password",
            headers: { authorization: `Bearer ${token}` },
            payload: { currentPassword, newPassword },
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(changePassword).toHaveBeenCalledWith(
            expect.anything(),
            expect.any(Function),
            AUTHENTICATED_USER.id, // taken from the token, not from the body
            currentPassword,
            newPassword,
        );
        expect(response.json()).toEqual({
            accessToken: "new-access-token",
            user: userAfterChange,
        });
        expect(response.cookies).toEqual([
            expect.objectContaining({
                name: "refreshToken",
                value: newRefreshToken,
                httpOnly: true,
                path: "/api/auth",
                sameSite: "Strict",
            }),
        ]);
    });

    it("should return a non-401 error when the current password is wrong", async () => {
        // Arrange
        const currentPassword = "old-password";
        const newPassword = "new-password";
        vi.mocked(changePassword).mockRejectedValue(
            new WrongCurrentPasswordError(),
        );

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/change-password",
            headers: { authorization: `Bearer ${token}` },
            payload: { currentPassword, newPassword },
        });

        // Assert
        expect(response.statusCode).not.toBe(401);
        expect(response.statusCode).toBe(
            HTTP_STATUS_BY_CODE[ErrorCode.ValidationFailed],
        );
        expect(response.json()).toMatchObject({
            code: ErrorCode.ValidationFailed,
        });
        expect(changePassword).toHaveBeenCalledWith(
            expect.anything(),
            expect.any(Function),
            AUTHENTICATED_USER.id, // taken from the token, not from the body
            currentPassword,
            newPassword,
        );
    });

    it("should let a user who must change their password call change-password", async () => {
        // Arrange
        const flaggedToken = app.jwt.sign({
            sub: "1",
            role: Role.Student,
            mustChangePassword: true,
        });
        vi.mocked(changePassword).mockResolvedValue({
            accessToken: "new-access-token",
            refreshToken: "b".repeat(64),
            user: AUTHENTICATED_USER,
        });

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/auth/change-password",
            headers: { authorization: `Bearer ${flaggedToken}` },
            payload: {
                currentPassword: "old-password",
                newPassword: "new-password",
            },
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(changePassword).toHaveBeenCalled();
    });
});

