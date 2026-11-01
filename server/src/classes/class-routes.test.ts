import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import { buildApp } from "../app";
import {
    createClass,
    addStudentsToClass,
    getClasses,
    getClassWithMembers,
    removeStudentsFromClass,
} from "./class-service";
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
import type { ClassRoom, ClassRoomAndMembers } from "./class-types";

vi.mock("./class-service", () => ({
    createClass: vi.fn(),
    addStudentsToClass: vi.fn(),
    getClasses: vi.fn(),
    getClassWithMembers: vi.fn(),
    removeStudentsFromClass: vi.fn(),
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

describe("GET /api/classes", () => {
    const classes: ClassRoom[] = [
        {
            id: 1,
            name: "some random class name",
        },
        {
            id: 2,
            name: "another random class name",
        },
    ];

    function getClassesRequest(jwt: string) {
        return app.inject({
            method: "GET",
            url: `/api/classes`,
            headers: {
                authorization: `Bearer ${jwt}`,
                "content-type": "application/json",
            },
        });
    }

    it("should answer 200 when classrooms exist in db", async () => {
        // Arrange
        vi.mocked(getClasses).mockResolvedValue(classes);

        // Act
        const response = await getClassesRequest(token);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(classes);
    });

    it("should answer 200 with an empty array when classrooms doesn't exist in db", async () => {
        // Arrange
        vi.mocked(getClasses).mockResolvedValue([]);

        // Act
        const response = await getClassesRequest(token);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual([]);
    });
});

describe("GET /api/classes/:classId", () => {
    const classId = 5;
    const classWithMembers: ClassRoomAndMembers = {
        id: classId,
        name: "some random class name",
        students: [
            {
                id: 1,
                lastname: "Doe",
                firstname: "Jane",
                email: "jane.doe@example.com",
                role: Role.Student,
                isActive: true,
            },
            {
                id: 2,
                lastname: "Doe",
                firstname: "John",
                email: "john.doe@example.com",
                role: Role.Student,
                isActive: false,
            },
        ],
    };

    function getClassRequest(jwt: string, id: number | string) {
        return app.inject({
            method: "GET",
            url: `/api/classes/${id}`,
            headers: { authorization: `Bearer ${jwt}` },
        });
    }

    it("should answer 200 with the class and its students when the class exists", async () => {
        // Arrange
        vi.mocked(getClassWithMembers).mockResolvedValue(classWithMembers);

        // Act
        const response = await getClassRequest(token, classId);

        // Assert
        expect(getClassWithMembers).toHaveBeenCalledWith(
            expect.anything(),
            classId, // a number, not "5": proves the param was coerced
        );
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(classWithMembers);
    });

    it("should answer 403 when a student tries to read a class", async () => {
        // Act
        const response = await getClassRequest(studentToken, classId);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(getClassWithMembers).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await getClassRequest(studentTokenFlagged, classId);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(getClassWithMembers).not.toHaveBeenCalled();
    });

    it.each([
        { name: "not a number", id: "abc" },
        { name: "zero", id: 0 },
    ])("should answer 400 when the class id is $name", async ({ id }) => {
        // Act
        const response = await getClassRequest(token, id);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(getClassWithMembers).not.toHaveBeenCalled();
    });

    it("should answer 404 when the class does not exist", async () => {
        // Arrange
        vi.mocked(getClassWithMembers).mockRejectedValue(
            new ClassNotFoundError(classId),
        );

        // Act
        const response = await getClassRequest(token, classId);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });
});

describe("DELETE /api/classes/:classId/members", () => {
    const classId = 1;
    const userIds = [1, 2, 3];

    function deleteClassMembers(
        jwt: string,
        id: number | string,
        payload: object,
    ) {
        return app.inject({
            method: "DELETE",
            url: `/api/classes/${id}/members`,
            headers: {
                authorization: `Bearer ${jwt}`,
                "content-type": "application/json", // without it, Fastify won't parse the body
            },
            payload,
        });
    }

    it("should answer 204 when the user ids list is valid", async () => {
        // Arrange
        vi.mocked(removeStudentsFromClass).mockResolvedValue();

        // Act
        const response = await deleteClassMembers(token, classId, { userIds });

        // Assert
        expect(removeStudentsFromClass).toHaveBeenCalledWith(
            expect.anything(),
            classId,
            userIds,
        );
        expect(response.statusCode).toBe(204);
    });

    it("should answer 403 when a student tries to remove students from a class", async () => {
        // Act
        const response = await deleteClassMembers(studentToken, classId, {
            userIds,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(removeStudentsFromClass).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await deleteClassMembers(
            studentTokenFlagged,
            classId,
            { userIds },
        );

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(removeStudentsFromClass).not.toHaveBeenCalled();
    });

    it.each([
        { name: "an empty list", id: classId, body: { userIds: [] } },
        { name: "no userIds", id: classId, body: {} },
        { name: "non-integer ids", id: classId, body: { userIds: [1.5] } },
        { name: "non-numeric ids", id: classId, body: { userIds: ["a"] } },
        {
            name: "a class id that is not a number",
            id: "abc",
            body: { userIds },
        },
        { name: "a class id of zero", id: 0, body: { userIds } },
    ])("should answer 400 when the request has $name", async ({ id, body }) => {
        // Act
        const response = await deleteClassMembers(token, id, body);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(removeStudentsFromClass).not.toHaveBeenCalled();
    });

    it("should answer 404 when the service throws ClassNotFoundError", async () => {
        // Arrange
        vi.mocked(removeStudentsFromClass).mockRejectedValue(
            new ClassNotFoundError(classId),
        );

        // Act
        const response = await deleteClassMembers(token, classId, { userIds });

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });
});
