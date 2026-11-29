import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import argon2 from "argon2";
import type { Pool } from "mysql2/promise";
import {
    findUserForLoginByEmail,
    findUserById,
    findUserForLoginById,
    updatePassword,
} from "../../src/users/user-repository";
import {
    login,
    logout,
    hashRefreshToken,
    refresh,
    changePassword,
} from "../../src/auth/auth-service";
import type {
    UserWithPasswordDate,
    UserForLogin,
} from "../../src/users/user-types";
import { Role } from "../../src/users/user-types";
import { ErrorCode } from "../../src/errors/error-code";
import {
    insertRefreshToken,
    deleteRefreshToken,
    findRefreshToken,
    deleteRefreshTokenByUserId,
} from "../../src/auth/refresh-token-repository";

import type { RefreshToken } from "../../src/auth/auth-types";
import {
    UnauthorizedError,
    WrongCurrentPasswordError,
    SamePasswordError,
} from "../../src/auth/auth-error";

vi.mock("../../src/users/user-repository");
vi.mock("../../src/auth/refresh-token-repository");
const pool = {} as Pool; // never used, the repository is mocked

beforeEach(() => {
    vi.clearAllMocks(); // no call history shared between tests
});

const signToken = vi.fn().mockReturnValue("fake-token");

let passwordHash: string;

function buildUserForLogin(): UserForLogin {
    return {
        id: 12,
        lastname: "Doe",
        firstname: "Jane",
        email: "jane@example.com",
        role: Role.Student,
        passwordHash,
        passwordChangedAt: new Date(),
    };
}

describe("login", () => {
    const PASSWORD = "MySecretPassword123!";
    let validUser: UserForLogin;

    beforeAll(async () => {
        passwordHash = await argon2.hash(PASSWORD); // a real hash that verifies PASSWORD
    });

    beforeEach(() => {
        vi.clearAllMocks(); // no call history shared between tests
        validUser = buildUserForLogin();
    });

    it("should throw Unauthorized when the password is wrong", async () => {
        // Arrange: the repository "finds" a user whose real password is PASSWORD
        vi.mocked(findUserForLoginByEmail).mockResolvedValue(validUser);

        // Act & Assert: we try with a different password (that still follows the rules)
        await expect(
            login(pool, signToken, validUser.email, "NotThePassword123!"),
        ).rejects.toMatchObject({ code: ErrorCode.Unauthorized });

        // nothing must be signed when the login fails
        expect(signToken).not.toHaveBeenCalled();
        expect(insertRefreshToken).not.toHaveBeenCalled();
    });

    it("should throw WeakPassword and not query the database when the password breaks the rules", async () => {
        // Act & Assert
        await expect(
            login(pool, signToken, validUser.email, "weak"),
        ).rejects.toMatchObject({
            code: ErrorCode.ValidationFailed,
            details: expect.arrayContaining(["at least one digit"]),
        });

        // nothing must be read nor signed
        expect(findUserForLoginByEmail).not.toHaveBeenCalled();
        expect(signToken).not.toHaveBeenCalled();
    });

    it("should throw Unauthorized when the email is unknown", async () => {
        // Arrange
        vi.mocked(findUserForLoginByEmail).mockResolvedValue(null);

        // Act & Assert
        await expect(
            login(pool, signToken, validUser.email, PASSWORD),
        ).rejects.toMatchObject({ code: ErrorCode.Unauthorized });

        // nothing must be signed when the login fails
        expect(signToken).not.toHaveBeenCalled();
        expect(insertRefreshToken).not.toHaveBeenCalled();
    });

    it("should return the access token, the refresh token and the user when the credentials are valid", async () => {
        // Arrange
        vi.mocked(findUserForLoginByEmail).mockResolvedValue(validUser);

        // Act
        const result = await login(pool, signToken, validUser.email, PASSWORD);

        // Assert
        expect(result).toEqual({
            accessToken: "fake-token",
            refreshToken: expect.any(String),
            user: {
                id: validUser.id,
                lastname: validUser.lastname,
                firstname: validUser.firstname,
                email: validUser.email,
                role: validUser.role,
                mustChangePassword: false,
            },
        });

        expect(signToken).toHaveBeenCalledWith({
            sub: String(validUser.id),
            role: Role.Student,
            mustChangePassword: false,
        });
    });

    it("should set mustChangePassword to true when passwordChangedAt is null", async () => {
        // Arrange
        const user = { ...validUser, passwordChangedAt: null };
        vi.mocked(findUserForLoginByEmail).mockResolvedValue(user);

        // Act
        const result = await login(pool, signToken, user.email, PASSWORD);

        // Assert
        expect(result.user.mustChangePassword).toBe(true);
    });

    it("should set mustChangePassword to false when passwordChangedAt is a date", async () => {
        // Arrange
        vi.mocked(findUserForLoginByEmail).mockResolvedValue(validUser);

        // Act
        const result = await login(pool, signToken, validUser.email, PASSWORD);

        // Assert
        expect(result.user.mustChangePassword).toBe(false);
    });

    it("should not expose the password hash when the credentials are valid", async () => {
        vi.mocked(findUserForLoginByEmail).mockResolvedValue(validUser);

        const result = await login(pool, signToken, validUser.email, PASSWORD);

        expect(JSON.stringify(result)).not.toContain(validUser.passwordHash);
    });

    it("should store the hash of the refresh token when the credentials are valid", async () => {
        // Arrange
        vi.mocked(findUserForLoginByEmail).mockResolvedValue(validUser);

        // Act
        const result = await login(pool, signToken, validUser.email, PASSWORD);

        // Assert
        const expectedHash = hashRefreshToken(result.refreshToken);
        expect(insertRefreshToken).toHaveBeenCalledWith(
            pool,
            expect.objectContaining({
                userId: validUser.id,
                tokenHash: expectedHash,
            }),
        );
    });

    it("should not store the raw refresh token when the credentials are valid", async () => {
        // Arrange
        vi.mocked(findUserForLoginByEmail).mockResolvedValue(validUser);

        // Act
        const result = await login(pool, signToken, validUser.email, PASSWORD);

        // Assert
        const stored = vi.mocked(insertRefreshToken).mock.calls[0][1];
        expect(JSON.stringify(stored)).not.toContain(result.refreshToken);
    });
});

describe("logout", () => {
    const refreshToken = "a".repeat(64);
    it("should delete the hash of the refresh token when a token is given", async () => {
        // Arrange
        vi.mocked(deleteRefreshToken).mockResolvedValue(true);

        // Act
        await logout(pool, refreshToken);

        // Assert
        expect(deleteRefreshToken).toHaveBeenCalledWith(
            pool,
            hashRefreshToken(refreshToken),
        );
    });

    it("should not throw when no row matches the token", async () => {
        // Arrange
        vi.mocked(deleteRefreshToken).mockResolvedValue(false);

        // Act & Assert
        await expect(logout(pool, refreshToken)).resolves.toBeUndefined();
    });

    it("should not call the repository when no token is given", async () => {
        // Act
        await logout(pool, undefined);
        await logout(pool, "");

        // Assert
        expect(deleteRefreshToken).not.toHaveBeenCalled();
    });
});

describe("refresh", () => {
    const oldRefreshToken = "a".repeat(64);
    const oldRefreshTokenHash = hashRefreshToken(oldRefreshToken);
    const signToken = vi.fn().mockReturnValue("fake-token");

    function buildStoredRefreshToken(): RefreshToken {
        return {
            userId: 12,
            tokenHash: oldRefreshTokenHash,
            expiresAt: new Date(Date.now() + 60 * 60 * 1000), // in 1 hour
            createdAt: new Date(),
        };
    }

    function buildUser(): UserWithPasswordDate {
        return {
            id: 12,
            lastname: "Doe",
            firstname: "Jane",
            email: "jane@example.com",
            role: Role.Student,
            passwordChangedAt: new Date(),
        };
    }

    it("should return a new access token, a new refresh token and the user when the token is valid", async () => {
        // Arrange
        const user = buildUser();
        vi.mocked(findRefreshToken).mockResolvedValue(
            buildStoredRefreshToken(),
        );
        vi.mocked(deleteRefreshToken).mockResolvedValue(true);
        vi.mocked(findUserById).mockResolvedValue(user);

        // Act
        const result = await refresh(pool, signToken, oldRefreshToken);

        // Assert
        expect(result).toEqual({
            accessToken: "fake-token",
            refreshToken: expect.any(String),
            user: {
                id: user.id,
                lastname: user.lastname,
                firstname: user.firstname,
                email: user.email,
                role: user.role,
                mustChangePassword: false,
            },
        });
        expect(signToken).toHaveBeenCalledWith({
            sub: String(user.id),
            role: user.role,
            mustChangePassword: false,
        });
    });

    it("should delete the old refresh token and store a different new one when the token is valid", async () => {
        // Arrange
        const user = buildUser();
        vi.mocked(findRefreshToken).mockResolvedValue(
            buildStoredRefreshToken(),
        );
        vi.mocked(deleteRefreshToken).mockResolvedValue(true);
        vi.mocked(findUserById).mockResolvedValue(user);

        // Act
        const result = await refresh(pool, signToken, oldRefreshToken);

        // Assert
        // 1. the OLD token's hash was deleted from the DB
        expect(deleteRefreshToken).toHaveBeenCalledWith(
            pool,
            hashRefreshToken(oldRefreshToken),
        );

        // 2. the NEW token is a different value from the old one
        const newRefreshToken = result.refreshToken;
        expect(newRefreshToken).not.toBe(oldRefreshToken);

        // 3. the hash of the NEW token was inserted (never the raw value)
        expect(insertRefreshToken).toHaveBeenCalledWith(
            pool,
            expect.objectContaining({
                userId: user.id,
                tokenHash: hashRefreshToken(newRefreshToken),
            }),
        );
    });

    it("should throw Unauthorized when no token is given", async () => {
        // Act & Assert
        await expect(refresh(pool, signToken, undefined)).rejects.toMatchObject(
            {
                code: ErrorCode.Unauthorized,
            },
        );
        expect(findRefreshToken).not.toHaveBeenCalled();
        expect(deleteRefreshToken).not.toHaveBeenCalled();
        expect(findUserById).not.toHaveBeenCalled();
        expect(signToken).not.toHaveBeenCalled();
        expect(insertRefreshToken).not.toHaveBeenCalled();
    });

    it("should throw Unauthorized when the token is unknown", async () => {
        // Arrange
        vi.mocked(findRefreshToken).mockResolvedValue(null);
        // Act & Assert
        await expect(
            refresh(pool, signToken, oldRefreshToken),
        ).rejects.toMatchObject({
            code: ErrorCode.Unauthorized,
        });
        expect(findRefreshToken).toHaveBeenCalledWith(
            pool,
            oldRefreshTokenHash,
        );
        expect(deleteRefreshToken).not.toHaveBeenCalled();
        expect(findUserById).not.toHaveBeenCalled();
        expect(signToken).not.toHaveBeenCalled();
        expect(insertRefreshToken).not.toHaveBeenCalled();
    });

    it("should throw Unauthorized when the token was already used", async () => {
        // Arrange
        vi.mocked(findRefreshToken).mockResolvedValue(
            buildStoredRefreshToken(),
        );
        vi.mocked(deleteRefreshToken).mockResolvedValue(false);
        // Act & Assert
        await expect(
            refresh(pool, signToken, oldRefreshToken),
        ).rejects.toMatchObject({
            code: ErrorCode.Unauthorized,
        });
        expect(findRefreshToken).toHaveBeenCalledWith(
            pool,
            oldRefreshTokenHash,
        );
        expect(deleteRefreshToken).toHaveBeenCalledWith(
            pool,
            oldRefreshTokenHash,
        );
        expect(findUserById).not.toHaveBeenCalled();
        expect(signToken).not.toHaveBeenCalled();
        expect(insertRefreshToken).not.toHaveBeenCalled();
    });

    it("should throw Unauthorized when the token is expired", async () => {
        // Arrange
        const expiredToken = {
            ...buildStoredRefreshToken(),
            expiresAt: new Date(Date.now() - 60 * 60 * 1000),
        }; // 1 hour ago
        vi.mocked(findRefreshToken).mockResolvedValue(expiredToken);
        vi.mocked(deleteRefreshToken).mockResolvedValue(true);
        // Act & Assert
        await expect(
            refresh(pool, signToken, oldRefreshToken),
        ).rejects.toMatchObject({
            code: ErrorCode.Unauthorized,
        });
        expect(findRefreshToken).toHaveBeenCalledWith(
            pool,
            oldRefreshTokenHash,
        );
        expect(deleteRefreshToken).toHaveBeenCalledWith(
            pool,
            oldRefreshTokenHash,
        );
        expect(findUserById).not.toHaveBeenCalled();
        expect(signToken).not.toHaveBeenCalled();
        expect(insertRefreshToken).not.toHaveBeenCalled();
    });

    it("should throw Unauthorized when the user no longer exists", async () => {
        // Arrange
        const storedToken = buildStoredRefreshToken();
        vi.mocked(findRefreshToken).mockResolvedValue(storedToken);
        vi.mocked(deleteRefreshToken).mockResolvedValue(true);
        vi.mocked(findUserById).mockResolvedValue(null);
        // Act & Assert
        await expect(
            refresh(pool, signToken, oldRefreshToken),
        ).rejects.toMatchObject({
            code: ErrorCode.Unauthorized,
        });
        expect(findRefreshToken).toHaveBeenCalledWith(
            pool,
            oldRefreshTokenHash,
        );
        expect(deleteRefreshToken).toHaveBeenCalledWith(
            pool,
            oldRefreshTokenHash,
        );
        expect(findUserById).toHaveBeenCalledWith(pool, storedToken.userId);
        expect(signToken).not.toHaveBeenCalled();
        expect(insertRefreshToken).not.toHaveBeenCalled();
    });
});

describe("changePassword", () => {
    const CURRENT_PASSWORD = "CurrentPassword123!";
    const NEW_PASSWORD = "NewPassword456!";

    // fake connection: lets us check that the writes happen in a transaction
    const connection = {
        beginTransaction: vi.fn(),
        commit: vi.fn(),
        rollback: vi.fn().mockResolvedValue(undefined),
        release: vi.fn(),
    };
    const txPool = {
        getConnection: vi.fn().mockResolvedValue(connection),
    } as unknown as Pool;

    beforeAll(async () => {
        passwordHash = await argon2.hash(CURRENT_PASSWORD);
    });

    function buildFreshUser(): UserWithPasswordDate {
        const { passwordHash, ...user } = buildUserForLogin();
        return { ...user, passwordChangedAt: new Date() }; // after the update
    }

    function callChangePassword(newPassword = NEW_PASSWORD) {
        return changePassword(
            txPool,
            signToken,
            12,
            CURRENT_PASSWORD,
            newPassword,
        );
    }

    beforeEach(() => {
        // happy path by default; each failure test overrides ONE thing
        vi.mocked(findUserForLoginById).mockResolvedValue(buildUserForLogin());
        vi.mocked(updatePassword).mockResolvedValue(true);
        vi.mocked(deleteRefreshTokenByUserId).mockResolvedValue(true);
        vi.mocked(findUserById).mockResolvedValue(buildFreshUser());
    });

    // ---------- the case where everything goes well ----------

    it("should return new tokens and the up-to-date user when the current password is correct", async () => {
        const result = await callChangePassword();

        expect(result).toEqual({
            accessToken: "fake-token",
            refreshToken: expect.any(String),
            user: expect.objectContaining({
                id: 12,
                mustChangePassword: false, // built from freshUser, not from the old user
            }),
        });
        expect(JSON.stringify(result)).not.toContain(passwordHash);
    });

    it("should store a hash of the new password, never the plaintext", async () => {
        await callChangePassword();

        const storedHash = vi.mocked(updatePassword).mock.calls[0][2];
        expect(storedHash).not.toBe(NEW_PASSWORD);
        expect(await argon2.verify(storedHash, NEW_PASSWORD)).toBe(true);
    });

    it("should do every write on the same connection, then commit", async () => {
        await callChangePassword();

        expect(connection.beginTransaction).toHaveBeenCalledOnce();
        expect(updatePassword).toHaveBeenCalledWith(
            connection,
            12,
            expect.any(String),
        );
        expect(deleteRefreshTokenByUserId).toHaveBeenCalledWith(connection, 12);
        expect(insertRefreshToken).toHaveBeenCalledWith(
            connection,
            expect.objectContaining({ userId: 12 }),
        );
        expect(connection.commit).toHaveBeenCalledOnce();
        expect(connection.rollback).not.toHaveBeenCalled();
        expect(connection.release).toHaveBeenCalledOnce();
    });

    it("should revoke the old refresh tokens BEFORE storing the new one", async () => {
        await callChangePassword();

        const deleteOrder = vi.mocked(deleteRefreshTokenByUserId).mock
            .invocationCallOrder[0];
        const insertOrder =
            vi.mocked(insertRefreshToken).mock.invocationCallOrder[0];
        expect(deleteOrder).toBeLessThan(insertOrder); // else we'd delete the new token
    });

    // ---------- the cases where nothing must change ----------

    it("should throw Unauthorized when the user does not exist", async () => {
        vi.mocked(findUserForLoginById).mockResolvedValue(null);

        await expect(callChangePassword()).rejects.toBeInstanceOf(
            UnauthorizedError,
        );

        expect(txPool.getConnection).not.toHaveBeenCalled();
        expect(updatePassword).not.toHaveBeenCalled();
    });

    it("should throw WrongCurrentPassword and change nothing when the current password is wrong", async () => {
        await expect(
            changePassword(
                txPool,
                signToken,
                12,
                "not-the-password",
                NEW_PASSWORD,
            ),
        ).rejects.toBeInstanceOf(WrongCurrentPasswordError);

        expect(txPool.getConnection).not.toHaveBeenCalled();
        expect(updatePassword).not.toHaveBeenCalled();
    });

    it("should throw WeakPassword with the broken rules and change nothing when the new password is weak", async () => {
        await expect(callChangePassword("weakpass")).rejects.toMatchObject({
            code: ErrorCode.ValidationFailed,
            details: expect.arrayContaining(["at least one digit"]),
        });

        expect(txPool.getConnection).not.toHaveBeenCalled();
        expect(updatePassword).not.toHaveBeenCalled();
    });

    it("should throw SamePassword and change nothing when the new password is the current one", async () => {
        await expect(
            callChangePassword(CURRENT_PASSWORD),
        ).rejects.toBeInstanceOf(SamePasswordError);

        expect(updatePassword).not.toHaveBeenCalled();
    });

    it("should roll back and not revoke the tokens when the update affects no row", async () => {
        vi.mocked(updatePassword).mockResolvedValue(false);

        await expect(callChangePassword()).rejects.toBeInstanceOf(
            UnauthorizedError,
        );

        expect(deleteRefreshTokenByUserId).not.toHaveBeenCalled();
        expect(insertRefreshToken).not.toHaveBeenCalled();
        expect(connection.rollback).toHaveBeenCalledOnce();
        expect(connection.commit).not.toHaveBeenCalled();
        expect(connection.release).toHaveBeenCalledOnce();
    });

    it("should roll back the new password when revoking the tokens fails", async () => {
        // the case the transaction exists for
        vi.mocked(deleteRefreshTokenByUserId).mockRejectedValue(
            new Error("database down"),
        );

        await expect(callChangePassword()).rejects.toThrow("database down");

        expect(connection.rollback).toHaveBeenCalledOnce();
        expect(connection.commit).not.toHaveBeenCalled();
        expect(connection.release).toHaveBeenCalledOnce();
    });

    it("should roll back when the user disappears before the session is rebuilt", async () => {
        vi.mocked(findUserById).mockResolvedValue(null);

        await expect(callChangePassword()).rejects.toBeInstanceOf(
            UnauthorizedError,
        );

        expect(signToken).not.toHaveBeenCalled();
        expect(connection.rollback).toHaveBeenCalledOnce();
    });
});
