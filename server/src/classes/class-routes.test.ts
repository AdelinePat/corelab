import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Pool } from 'mysql2/promise';
import { buildApp } from '../app';
import { createClass } from './class-service';
import { ErrorCode } from '../errors/error-code';
import { Role } from '../users/user-types';
import type { Db } from 'mongodb';
import { ClassAlreadyExistsError, InvalidClassNameError } from './class-error';

const postClassesUrl = '/api/classes';
vi.mock('./class-service', () => ({
    createClass: vi.fn(),
}));

const validClass = {
    id: 1,
    name: 'random class name',
};

let app: ReturnType<typeof buildApp>;
let token: string;
let studentToken: string;
let studentTokenFlagged: string;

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

beforeEach(async () => {
    vi.clearAllMocks();
    app = buildApp({} as Pool, {} as Db, CONFIG, false);
    await app.ready();
    token = app.jwt.sign({
        sub: '1',
        role: Role.Admin,
        mustChangePassword: false,
    });
    studentToken = app.jwt.sign({
        sub: '1',
        role: Role.Student,
        mustChangePassword: false,
    });
    studentTokenFlagged = app.jwt.sign({
        sub: '1',
        role: Role.Student,
        mustChangePassword: true,
    });
});

afterEach(async () => {
    await app.close();
});

function postClass(jwt: string, payload: object) {
    return app.inject({
        method: 'POST',
        url: postClassesUrl,
        headers: {
            authorization: `Bearer ${jwt}`,
            'content-type': 'application/json',
        },
        payload,
    });
}

describe('POST /api/classes', () => {
    it('should answer 201 with the created class when the classname is valid', async () => {
        // Arrange
        vi.mocked(createClass).mockResolvedValue(validClass);

        // Act
        const response = await postClass(token, { name: validClass.name });

        // Assert
        expect(createClass).toHaveBeenCalledWith(
            expect.anything(),
            validClass.name,
        );
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(validClass);
    });

    it('should answer 403 when a student tries to access that route', async () => {
        // Act
        const response = await postClass(studentToken, {
            name: validClass.name,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(createClass).not.toHaveBeenCalled();
    });

    it('should answer PasswordChangeRequired before checking the role when the password was not changed yet', async () => {
        // Act
        const response = await postClass(studentTokenFlagged, {
            name: validClass.name,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(createClass).not.toHaveBeenCalled();
    });

    it('should answer 400 when the body has no name', async () => {
        // Act
        const response = await postClass(token, {});

        // Assert
        expect(response.statusCode).toBe(400);
        expect(createClass).not.toHaveBeenCalled();
    });

    it.each([
        {
            error: new InvalidClassNameError(),
            status: 422,
            code: ErrorCode.ValidationFailed,
        },
        {
            error: new ClassAlreadyExistsError(validClass.name),
            status: 409,
            code: ErrorCode.Conflict,
        },
    ])(
        'should answer $status when the service throws $error.name',
        async ({ error, status, code }) => {
            // Arrange
            vi.mocked(createClass).mockRejectedValue(error);

            // Act
            const response = await postClass(token, { name: validClass.name });

            // Assert
            expect(response.statusCode).toBe(status);
            expect(response.json().code).toBe(code);
        },
    );
});
