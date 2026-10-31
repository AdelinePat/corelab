import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import { buildApp } from "../app";
import { createClass, addStudentsToClass } from "./class-service";
import { ErrorCode } from "../errors/error-code";
import { Role } from "../users/user-types";
import type { Db } from "mongodb";
import {
    ClassAlreadyExistsError,
    InvalidClassNameError,
    InvalidClassMembersError,
    ClassNotFoundError,
    type ClassMemberProblem,
    ClassMemberProblemCode,
} from "./class-error";
import { UsersDoesNotExistError } from "../users/user-error";
import { HTTP_STATUS_BY_CODE } from "../errors/error-by-status";

vi.mock("./class-service", () => ({
    createClass: vi.fn(),
    addStudentsToClass: vi.fn(),
}));

const validClass = {
    id: 1,
    name: "random class name",
};

let app: ReturnType<typeof buildApp>;
let token: string;
let studentToken: string;
let studentTokenFlagged: string;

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

beforeEach(async () => {
    vi.clearAllMocks();
    app = buildApp({} as Pool, {} as Db, CONFIG, false);
    await app.ready();
    token = app.jwt.sign({
        sub: "1",
        role: Role.Admin,
        mustChangePassword: false,
    });
    studentToken = app.jwt.sign({
        sub: "1",
        role: Role.Student,
        mustChangePassword: false,
    });
    studentTokenFlagged = app.jwt.sign({
        sub: "1",
        role: Role.Student,
        mustChangePassword: true,
    });
});

afterEach(async () => {
    await app.close();
});

describe("POST /api/classes", () => {
    const postClassesUrl = "/api/classes";
    function postClass(jwt: string, payload: object) {
        return app.inject({
            method: "POST",
            url: postClassesUrl,
            headers: {
                authorization: `Bearer ${jwt}`,
                "content-type": "application/json",
            },
            payload,
        });
    }

    it("should answer 201 with the created class when the classname is valid", async () => {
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

    it("should answer 403 when a student tries to access that route", async () => {
        // Act
        const response = await postClass(studentToken, {
            name: validClass.name,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(createClass).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await postClass(studentTokenFlagged, {
            name: validClass.name,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(createClass).not.toHaveBeenCalled();
    });

    it("should answer 400 when the body has no name", async () => {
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
        "should answer $status when the service throws $error.name",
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

describe("POST /api/classes/:classId/members", () => {
    const classId = 1;
    const userIds = [1, 2, 3];
    const userIdsSet = new Set(userIds);
    const problems: ClassMemberProblem[] = [
        {
            userId: 1,
            reason: ClassMemberProblemCode.NotFound,
        },
        {
            userId: 2,
            reason: ClassMemberProblemCode.Archived,
        },
        {
            userId: 3,
            reason: ClassMemberProblemCode.NotAStudent,
        },
    ];

    function postClassMembers(jwt: string, classId: number, payload: object) {
        return app.inject({
            method: "POST",
            url: `/api/classes/${classId}/members`,
            headers: {
                authorization: `Bearer ${jwt}`,
                "content-type": "application/json",
            },
            payload,
        });
    }

    it("should answer 204 when the user ids list is valid", async () => {
        // Arrange
        vi.mocked(addStudentsToClass).mockResolvedValue();

        // Act
        const response = await postClassMembers(token, classId, { userIds });

        // Assert
        expect(addStudentsToClass).toHaveBeenCalledWith(
            expect.anything(),
            classId,
            userIds,
        );
        expect(response.statusCode).toBe(204);
    });

    it("should answer 403 when a student tries to add student to a class", async () => {
        // Act
        const response = await postClassMembers(studentToken, classId, {
            userIds,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(addStudentsToClass).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await postClassMembers(studentTokenFlagged, classId, {
            userIds,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(addStudentsToClass).not.toHaveBeenCalled();
    });

    it.each([
        { name: "an empty list", body: { userIds: [] } },
        { name: "no userIds", body: {} },
        { name: "non-integer ids", body: { userIds: [1.5] } },
        { name: "non-numeric ids", body: { userIds: ["a"] } },
    ])("should answer 400 when the body has $name", async ({ body }) => {
        const response = await postClassMembers(token, classId, body);

        expect(response.statusCode).toBe(400);
        expect(addStudentsToClass).not.toHaveBeenCalled();
    });

    it.each([
        {
            error: new ClassNotFoundError(classId),
            status: HTTP_STATUS_BY_CODE[ErrorCode.NotFound],
            code: ErrorCode.NotFound,
        },
        {
            error: new UsersDoesNotExistError(userIdsSet),
            status: HTTP_STATUS_BY_CODE[ErrorCode.NotFound],
            code: ErrorCode.NotFound,
        },
    ])(
        "should answer $status when the service throws $error.name",
        async ({ error, status, code }) => {
            vi.mocked(addStudentsToClass).mockRejectedValue(error);

            const response = await postClassMembers(token, classId, {
                userIds,
            });

            expect(response.statusCode).toBe(status);
            expect(response.json().code).toBe(code);
        },
    );

    it("should send the list of problems to the client when the members are invalid", async () => {
        vi.mocked(addStudentsToClass).mockRejectedValue(
            new InvalidClassMembersError(problems),
        );

        const response = await postClassMembers(token, classId, { userIds });

        expect(response.statusCode).toBe(422);
        expect(response.json().details.problems).toEqual(problems);
    });
});
