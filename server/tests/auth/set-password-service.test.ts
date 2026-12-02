import { beforeEach, describe, expect, it, vi } from "vitest";
import argon2 from "argon2";
import type { Pool } from "mysql2/promise";
import { setPasswordWithLink } from "../../src/auth/auth-service";
import { findUserById, updatePassword } from "../../src/users/user-repository";
import { deleteRefreshTokenByUserId, insertRefreshToken } from "../../src/auth/refresh-token-repository";
import {
    consumePasswordToken,
    findPasswordToken,
    invalidatePasswordTokensOfUser,
} from "../../src/auth/password-token-repository";
import { PasswordTokenPurpose } from "../../src/auth/password-token-types";
import { hashToken } from "../../src/auth/token-hash";
import { InvalidPasswordTokenError, WeakPasswordError } from "../../src/auth/auth-error";
import { Role } from "../../src/users/user-types";

vi.mock("../../src/users/user-repository", () => ({
    findUserById: vi.fn(),
    updatePassword: vi.fn(),
    findUserForLoginByEmail: vi.fn(),
    findUserForLoginById: vi.fn(),
}));
vi.mock("../../src/auth/refresh-token-repository", () => ({
    insertRefreshToken: vi.fn(),
    deleteRefreshToken: vi.fn(),
    findRefreshToken: vi.fn(),
    deleteRefreshTokenByUserId: vi.fn(),
}));
vi.mock("../../src/auth/password-token-repository", () => ({
    findPasswordToken: vi.fn(),
    consumePasswordToken: vi.fn(),
    invalidatePasswordTokensOfUser: vi.fn(),
}));

const RAW = "a".repeat(64);
const STRONG = "Correct-Horse-42!";
const USER_ID = 7;

const conn = { beginTransaction: vi.fn(), commit: vi.fn(), rollback: vi.fn(), release: vi.fn() };
const pool = { getConnection: vi.fn() } as unknown as Pool;
const signToken = vi.fn().mockReturnValue("access-token");

function validToken(changes = {}) {
    return {
        userId: USER_ID,
        tokenHash: hashToken(RAW),
        purpose: PasswordTokenPurpose.Invite,
        expiresAt: new Date(Date.now() + 60_000),
        usedAt: null,
        ...changes,
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(pool.getConnection).mockResolvedValue(conn as never);
    conn.rollback.mockResolvedValue(undefined);
    vi.mocked(findPasswordToken).mockResolvedValue(validToken());
    vi.mocked(consumePasswordToken).mockResolvedValue(true);
    vi.mocked(updatePassword).mockResolvedValue(true);
    vi.mocked(findUserById).mockResolvedValue({
        id: USER_ID,
        firstname: "Ada",
        lastname: "Lovelace",
        email: "ada@example.com",
        role: Role.Student,
        passwordChangedAt: new Date(),
    });
});

describe("setPasswordWithLink", () => {
    it("should save the new password and log the user in", async () => {
        // Act
        const result = await setPasswordWithLink(pool, signToken, RAW, STRONG);

        // Assert
        expect(result.accessToken).toBe("access-token");
        expect(result.refreshToken).toMatch(/^[a-f0-9]{64}$/);
        expect(result.user).toMatchObject({ id: USER_ID, mustChangePassword: false });
        const savedHash = vi.mocked(updatePassword).mock.calls[0][2];
        expect(await argon2.verify(savedHash, STRONG)).toBe(true);
        expect(conn.commit).toHaveBeenCalled();
    });

    it("should look the link up by its hash, never by the raw token", async () => {
        // Act
        await setPasswordWithLink(pool, signToken, RAW, STRONG);

        // Assert
        expect(findPasswordToken).toHaveBeenCalledWith(pool, hashToken(RAW));
    });

    it("should use the link, stop the other links and revoke every old session, in the transaction", async () => {
        // Act
        await setPasswordWithLink(pool, signToken, RAW, STRONG);

        // Assert
        expect(consumePasswordToken).toHaveBeenCalledWith(conn, hashToken(RAW), expect.any(Date));
        expect(invalidatePasswordTokensOfUser).toHaveBeenCalledWith(conn, USER_ID, expect.any(Date));
        expect(deleteRefreshTokenByUserId).toHaveBeenCalledWith(conn, USER_ID);
        expect(insertRefreshToken).toHaveBeenCalledWith(conn, expect.objectContaining({ userId: USER_ID }));
        // the link is used BEFORE the password changes
        expect(vi.mocked(consumePasswordToken).mock.invocationCallOrder[0]).toBeLessThan(
            vi.mocked(updatePassword).mock.invocationCallOrder[0],
        );
    });

    it.each([
        ["unknown", null],
        ["already used", validToken({ usedAt: new Date() })],
        ["expired", validToken({ expiresAt: new Date(Date.now() - 1000) })],
    ])("should refuse a link that is %s, with the same error", async (_case, token) => {
        // Arrange
        vi.mocked(findPasswordToken).mockResolvedValue(token);

        // Act & Assert
        await expect(setPasswordWithLink(pool, signToken, RAW, STRONG)).rejects.toBeInstanceOf(InvalidPasswordTokenError);
        expect(updatePassword).not.toHaveBeenCalled();
    });

    it("should refuse a weak password, with the rules that are not met", async () => {
        // Act & Assert
        await expect(setPasswordWithLink(pool, signToken, RAW, "short")).rejects.toBeInstanceOf(WeakPasswordError);
        expect(pool.getConnection).not.toHaveBeenCalled();
    });

    it("should roll everything back when the link was used in the meantime (double submit)", async () => {
        // Arrange: the check passed, but another request used the link first
        vi.mocked(consumePasswordToken).mockResolvedValue(false);

        // Act & Assert
        await expect(setPasswordWithLink(pool, signToken, RAW, STRONG)).rejects.toBeInstanceOf(InvalidPasswordTokenError);
        expect(updatePassword).not.toHaveBeenCalled();
        expect(conn.rollback).toHaveBeenCalled();
        expect(conn.commit).not.toHaveBeenCalled();
        expect(conn.release).toHaveBeenCalled();
    });
});
