import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Pool } from 'mysql2/promise';
import { buildApp } from '../app';
import { login, logout } from './auth-service';
import type { LoginResult, AuthenticatedUser } from './auth-types';
import { Role } from '../users/user-types';
import RamError from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

let app: ReturnType<typeof buildApp>;

const CONFIG = {
    server: { host: 'localhost', port: 1000 },
    jwt: {
        secret: 'abcdefghijklmnopqrstuvwxyz1234567890',
    },
    mysql: {
        host: 'host',
        database: 'mysql-db',
        user: 'mysql-user',
        password: 'mysql-password',
    },
    mongo: {
        host: 'host',
        database: 'mongo-db',
        user: 'mongo-user',
        password: 'mongo-password',
    },
};

const AUTHENTICATED_USER: AuthenticatedUser = {
    id: 1,
    lastname: 'Doe',
    firstname: 'John',
    email: 'john.doe@email.com',
    role: Role.Student,
    mustChangePassword: true,
};

beforeEach(() => {
    vi.clearAllMocks();
    app = buildApp({} as Pool, CONFIG, false);
});

afterEach(async () => {
    await app.close();
});

vi.mock('./auth-service', () => ({
    login: vi.fn(),
    logout: vi.fn(),
}));

describe('POST /api/auth/login', () => {
    it('should answer 200 with the user and set the refresh token cookie when the credentials are valid', async () => {
        // Arrange
        const serviceResult: LoginResult = {
            accessToken: 'fake-token',
            refreshToken: 'a'.repeat(64),
            user: AUTHENTICATED_USER,
        };
        vi.mocked(login).mockResolvedValue(serviceResult);

        // Act
        const response = await app.inject({
            method: 'POST',
            url: '/api/auth/login',
            headers: { 'content-type': 'application/json' },
            payload: {
                email: AUTHENTICATED_USER.email,
                password: 'fake-pawword',
            },
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({
            accessToken: 'fake-token',
            user: AUTHENTICATED_USER,
        });
        expect(response.cookies).toEqual([
            expect.objectContaining({
                name: 'refreshToken',
                value: serviceResult.refreshToken,
                httpOnly: true,
                path: '/api/auth',
                sameSite: 'Strict',
            }),
        ]);
    });

    it('should answer 401 when the credentials are invalid', async () => {
        // Arrange
        vi.mocked(login).mockRejectedValue(
            new RamError(ErrorCode.Unauthorized, 'Invalid email or password'),
        );

        // Act
        const response = await app.inject({
            method: 'POST',
            url: '/api/auth/login',
            payload: { email: 'john.doe@email.com', password: 'wrong' },
        });

        // Assert
        expect(response.statusCode).toBe(401);
        expect(response.json()).toMatchObject({ code: ErrorCode.Unauthorized });
        expect(response.cookies).toHaveLength(0); // no cookie on failure
    });

    it('should answer 400 when the password is missing', async () => {
        const response = await app.inject({
            method: 'POST',
            url: '/api/auth/login',
            payload: { email: 'john.doe@email.com' },
        });

        expect(response.statusCode).toBe(400);
        expect(login).not.toHaveBeenCalled();
    });
});

describe('POST /api/auth/logout', () => {
    it('should answer 204, delete the token and clear the cookie when a cookie is sent', async () => {
        // Arrange
        const refreshToken = 'a'.repeat(64);
        vi.mocked(logout).mockResolvedValue(undefined);

        // Act
        const response = await app.inject({
            method: 'POST',
            url: '/api/auth/logout',
            cookies: { refreshToken },
        });

        // Assert
        expect(response.statusCode).toBe(204);
        expect(logout).toHaveBeenCalledWith(expect.anything(), refreshToken);
        expect(response.cookies).toEqual([
            expect.objectContaining({
                name: 'refreshToken',
                value: '',
                path: '/api/auth',
            }),
        ]);
    });


    it('should answer 204 and call logout with undefined when no cookie is sent', async () => {
        // Arrange
        vi.mocked(logout).mockResolvedValue(undefined);

        // Act
        const response = await app.inject({
            method: 'POST',
            url: '/api/auth/logout',
        });

        // Assert
        expect(response.statusCode).toBe(204);
        expect(logout).toHaveBeenCalledWith(expect.anything(), undefined);
        expect(response.cookies).toEqual([
            expect.objectContaining({
                name: 'refreshToken',
                value: '',
                path: '/api/auth',
            }),
        ]);
    });
});
