import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import argon2 from 'argon2';
import type { Pool } from 'mysql2/promise';
import { findUserForLogin, findUserById } from '../users/user-repository';
import { login, logout, hashRefreshToken, refresh } from './auth-service';
import type { UserWithPasswordDate, UserForLogin } from '../users/user-types';
import { Role } from '../users/user-types';
import { ErrorCode } from '../errors/error-code';
import {
    insertRefreshToken,
    deleteRefreshToken,
    findRefreshToken,
} from './refresh-token-repository';

import type { RefreshToken } from './auth-types';

vi.mock('../users/user-repository');
vi.mock('./refresh-token-repository');
const pool = {} as Pool; // never used, the repository is mocked

beforeEach(() => {
    vi.clearAllMocks(); // no call history shared between tests
});

const signToken = vi.fn().mockReturnValue('fake-token');

describe('login', () => {
    const PASSWORD = 'MySecretPassword123!';
    let passwordHash: string;
    let validUser: UserForLogin;

    function buildUserForLogin(): UserForLogin {
        return {
            id: 12,
            lastname: 'Doe',
            firstname: 'Jane',
            email: 'jane@example.com',
            role: Role.Student,
            passwordHash,
            passwordChangedAt: new Date(),
        };
    }

    beforeAll(async () => {
        passwordHash = await argon2.hash(PASSWORD); // a real hash that verifies PASSWORD
    });

    beforeEach(() => {
        vi.clearAllMocks(); // no call history shared between tests
        validUser = buildUserForLogin();
    });

    it('should throw Unauthorized when the password is wrong', async () => {
        // Arrange: the repository "finds" a user whose real password is PASSWORD
        vi.mocked(findUserForLogin).mockResolvedValue(validUser);

        // Act & Assert: we try with a different password
        await expect(
            login(pool, signToken, validUser.email, 'not-the-password'),
        ).rejects.toMatchObject({ code: ErrorCode.Unauthorized });

        // nothing must be signed when the login fails
        expect(signToken).not.toHaveBeenCalled();
        expect(insertRefreshToken).not.toHaveBeenCalled();
    });

    it('should throw Unauthorized when the email is unknown', async () => {
        // Arrange
        vi.mocked(findUserForLogin).mockResolvedValue(null);

        // Act & Assert
        await expect(
            login(pool, signToken, validUser.email, PASSWORD),
        ).rejects.toMatchObject({ code: ErrorCode.Unauthorized });

        // nothing must be signed when the login fails
        expect(signToken).not.toHaveBeenCalled();
        expect(insertRefreshToken).not.toHaveBeenCalled();
    });

    it('should return the access token, the refresh token and the user when the credentials are valid', async () => {
        // Arrange
        vi.mocked(findUserForLogin).mockResolvedValue(validUser);

        // Act
        const result = await login(pool, signToken, validUser.email, PASSWORD);

        // Assert
        expect(result).toEqual({
            accessToken: 'fake-token',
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
        });
    });

    it('should set mustChangePassword to true when passwordChangedAt is null', async () => {
        // Arrange
        const user = { ...validUser, passwordChangedAt: null };
        vi.mocked(findUserForLogin).mockResolvedValue(user);

        // Act
        const result = await login(pool, signToken, user.email, PASSWORD);

        // Assert
        expect(result.user.mustChangePassword).toBe(true);
    });

    it('should set mustChangePassword to false when passwordChangedAt is a date', async () => {
        // Arrange
        vi.mocked(findUserForLogin).mockResolvedValue(validUser);

        // Act
        const result = await login(pool, signToken, validUser.email, PASSWORD);

        // Assert
        expect(result.user.mustChangePassword).toBe(false);
    });

    it('should not expose the password hash when the credentials are valid', async () => {
        vi.mocked(findUserForLogin).mockResolvedValue(validUser);

        const result = await login(pool, signToken, validUser.email, PASSWORD);

        expect(JSON.stringify(result)).not.toContain(validUser.passwordHash);
    });

    it('should store the hash of the refresh token when the credentials are valid', async () => {
        // Arrange
        vi.mocked(findUserForLogin).mockResolvedValue(validUser);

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

    it('should not store the raw refresh token when the credentials are valid', async () => {
        // Arrange
        vi.mocked(findUserForLogin).mockResolvedValue(validUser);

        // Act
        const result = await login(pool, signToken, validUser.email, PASSWORD);

        // Assert
        const stored = vi.mocked(insertRefreshToken).mock.calls[0][1];
        expect(JSON.stringify(stored)).not.toContain(result.refreshToken);
    });
});

describe('logout', () => {
    const refreshToken = 'a'.repeat(64);
    it('should delete the hash of the refresh token when a token is given', async () => {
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

    it('should not throw when no row matches the token', async () => {
        // Arrange
        vi.mocked(deleteRefreshToken).mockResolvedValue(false);

        // Act & Assert
        await expect(logout(pool, refreshToken)).resolves.toBeUndefined();
    });

    it('should not call the repository when no token is given', async () => {
        // Act
        await logout(pool, undefined);
        await logout(pool, '');

        // Assert
        expect(deleteRefreshToken).not.toHaveBeenCalled();
    });
});

describe('refresh', () => {
    const oldRefreshToken = 'a'.repeat(64);
    const oldRefreshTokenHash = hashRefreshToken(oldRefreshToken);
    const signToken = vi.fn().mockReturnValue('fake-token');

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
            lastname: 'Doe',
            firstname: 'Jane',
            email: 'jane@example.com',
            role: Role.Student,
            passwordChangedAt: new Date(),
        };
    }

    it('should return a new access token, a new refresh token and the user when the token is valid', async () => {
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
            accessToken: 'fake-token',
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
        });
    });

    it('should delete the old refresh token and store a different new one when the token is valid', async () => {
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

    it('should throw Unauthorized when no token is given', async () => {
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

    it('should throw Unauthorized when the token is unknown', async () => {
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

    it('should throw Unauthorized when the token was already used', async () => {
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

    it('should throw Unauthorized when the token is expired', async () => {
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

    it('should throw Unauthorized when the user no longer exists', async () => {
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
