import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import argon2 from 'argon2';
import type { Pool } from 'mysql2/promise';
import { findUserForLogin } from '../users/user-repository';
import { login, logout, hashRefreshToken } from './auth-service';
import { type UserForLogin, Role } from '../users/user-types';
import { ErrorCode } from '../errors/error-code';
import {
    insertRefreshToken,
    deleteRefreshToken,
} from './refresh-token-repository';

vi.mock('../users/user-repository');
vi.mock('./refresh-token-repository');

describe('login', () => {
    const PASSWORD = 'MySecretPassword123!';
    const pool = {} as Pool; // never used, the repository is mocked
    const signToken = vi.fn().mockReturnValue('fake-token');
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
    const pool = {} as Pool; // never used, the repository is mocked

    beforeEach(() => {
        vi.clearAllMocks(); // no call history shared between tests
    });

    it('should delete the hash of the refresh token when a token is given', async () => {
        // Arrange
        const refreshToken = 'a'.repeat(64);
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
        const refreshToken = 'a'.repeat(64);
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
