import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import { buildApp } from "../../src/app";
import {
    createClass,
    addStudentsToClass,
    getClasses,
    getClassWithMembers,
    removeStudentsFromClass,
} from "../../src/classes/class-service";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import type { Db } from "mongodb";
import {
    assignCoursesToClass,
    removeCoursesFromClass,
    listCoursesByClassId,
    adminListCourseLessons,
    setLessonRelease,
} from "../../src/courses/course-service";
import {
    CourseNotFoundError,
    CourseNotAssignedError,
    CourseProblemCode,
    InvalidCourseError,
    type CourseProblem,
} from "../../src/courses/course-error";
import {
    ClassAlreadyExistsError,
    InvalidClassNameError,
    InvalidClassMembersError,
    ClassNotFoundError,
    type ClassMemberProblem,
    ClassMemberProblemCode,
} from "../../src/classes/class-error";
import { UsersDoesNotExistError } from "../../src/users/user-error";
import { HTTP_STATUS_BY_CODE } from "../../src/errors/error-by-status";
import type {
    ClassRoom,
    ClassRoomAndMembers,
} from "../../src/classes/class-types";
import type { Course } from "../../src/courses/course-types";
import type {
    LessonMetadata,
    LessonRelease,
} from "../../src/lessons/lesson-types";
import { LessonNotFoundError } from "../../src/lessons/lesson-error";

vi.mock("../../src/classes/class-service", () => ({
    createClass: vi.fn(),
    addStudentsToClass: vi.fn(),
    getClasses: vi.fn(),
    getClassWithMembers: vi.fn(),
    removeStudentsFromClass: vi.fn(),
}));

vi.mock("../../src/courses/course-service", () => ({
    assignCoursesToClass: vi.fn(),
    removeCoursesFromClass: vi.fn(),
    listCoursesByClassId: vi.fn(),
    adminListCourseLessons: vi.fn(),
    setLessonRelease: vi.fn(),
    listAllActiveCourses: vi.fn(),
    getCourseById: vi.fn(),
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

describe("POST /api/classes/:classId/courses", () => {
    const classId = 1;
    const courseIds = [1, 2, 3];
    const problems: CourseProblem[] = [
        { courseId: 1, reason: CourseProblemCode.NotFound },
        { courseId: 2, reason: CourseProblemCode.Archived },
    ];

    function postClassCourses(
        jwt: string,
        id: number | string,
        payload: object,
    ) {
        return app.inject({
            method: "POST",
            url: `/api/classes/${id}/courses`,
            headers: {
                authorization: `Bearer ${jwt}`,
                "content-type": "application/json",
            },
            payload,
        });
    }

    it("should answer 204 when the course ids list is valid", async () => {
        // Arrange
        vi.mocked(assignCoursesToClass).mockResolvedValue();

        // Act
        const response = await postClassCourses(token, classId, { courseIds });

        // Assert
        expect(assignCoursesToClass).toHaveBeenCalledWith(
            expect.anything(),
            classId,
            courseIds,
        );
        expect(response.statusCode).toBe(204);
    });

    it("should answer 403 when a student tries to assign courses to a class", async () => {
        // Act
        const response = await postClassCourses(studentToken, classId, {
            courseIds,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(assignCoursesToClass).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await postClassCourses(studentTokenFlagged, classId, {
            courseIds,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(assignCoursesToClass).not.toHaveBeenCalled();
    });

    it.each([
        { name: "an empty list", id: classId, body: { courseIds: [] } },
        { name: "no courseIds", id: classId, body: {} },
        { name: "non-integer ids", id: classId, body: { courseIds: [1.5] } },
        { name: "non-numeric ids", id: classId, body: { courseIds: ["a"] } },
        { name: "an id of zero", id: classId, body: { courseIds: [0] } },
        {
            name: "a class id that is not a number",
            id: "abc",
            body: { courseIds },
        },
        { name: "a class id of zero", id: 0, body: { courseIds } },
    ])("should answer 400 when the request has $name", async ({ id, body }) => {
        // Act
        const response = await postClassCourses(token, id, body);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(assignCoursesToClass).not.toHaveBeenCalled();
    });

    it("should answer 404 when the service throws ClassNotFoundError", async () => {
        // Arrange
        vi.mocked(assignCoursesToClass).mockRejectedValue(
            new ClassNotFoundError(classId),
        );

        // Act
        const response = await postClassCourses(token, classId, { courseIds });

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it("should send the list of problems to the client when the courses are invalid", async () => {
        // Arrange
        vi.mocked(assignCoursesToClass).mockRejectedValue(
            new InvalidCourseError(problems),
        );

        // Act
        const response = await postClassCourses(token, classId, { courseIds });

        // Assert
        expect(response.statusCode).toBe(422);
        expect(response.json().code).toBe(ErrorCode.ValidationFailed);
        expect(response.json().details.problems).toEqual(problems);
    });
});

describe("DELETE /api/classes/:classId/courses", () => {
    const classId = 1;
    const courseIds = [1, 2, 3];

    function deleteClassCourses(
        jwt: string,
        id: number | string,
        payload: object,
    ) {
        return app.inject({
            method: "DELETE",
            url: `/api/classes/${id}/courses`,
            headers: {
                authorization: `Bearer ${jwt}`,
                "content-type": "application/json", // without it, Fastify won't parse the body
            },
            payload,
        });
    }

    it("should answer 204 when the course ids list is valid", async () => {
        // Arrange
        vi.mocked(removeCoursesFromClass).mockResolvedValue();

        // Act
        const response = await deleteClassCourses(token, classId, {
            courseIds,
        });

        // Assert
        expect(removeCoursesFromClass).toHaveBeenCalledWith(
            expect.anything(),
            classId,
            courseIds,
        );
        expect(response.statusCode).toBe(204);
    });

    it("should answer 403 when a student tries to remove courses from a class", async () => {
        // Act
        const response = await deleteClassCourses(studentToken, classId, {
            courseIds,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(removeCoursesFromClass).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await deleteClassCourses(
            studentTokenFlagged,
            classId,
            { courseIds },
        );

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(removeCoursesFromClass).not.toHaveBeenCalled();
    });

    it.each([
        { name: "an empty list", id: classId, body: { courseIds: [] } },
        { name: "no courseIds", id: classId, body: {} },
        { name: "non-integer ids", id: classId, body: { courseIds: [1.5] } },
        { name: "non-numeric ids", id: classId, body: { courseIds: ["a"] } },
        {
            name: "a class id that is not a number",
            id: "abc",
            body: { courseIds },
        },
        { name: "a class id of zero", id: 0, body: { courseIds } },
    ])("should answer 400 when the request has $name", async ({ id, body }) => {
        // Act
        const response = await deleteClassCourses(token, id, body);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(removeCoursesFromClass).not.toHaveBeenCalled();
    });

    it("should answer 404 when the service throws ClassNotFoundError", async () => {
        // Arrange
        vi.mocked(removeCoursesFromClass).mockRejectedValue(
            new ClassNotFoundError(classId),
        );

        // Act
        const response = await deleteClassCourses(token, classId, {
            courseIds,
        });

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });
});

describe("GET /api/classes/:classId/courses", () => {
    const classId = 5;
    const courses: Course[] = [
        { id: 1, title: "Algebra", description: "Intro to algebra" },
        { id: 2, title: "Geometry", description: null },
    ];

    function getClassCourses(jwt: string, id: number | string) {
        return app.inject({
            method: "GET",
            url: `/api/classes/${id}/courses`,
            headers: { authorization: `Bearer ${jwt}` },
        });
    }

    it("should answer 200 with the courses assigned to the class", async () => {
        // Arrange
        vi.mocked(listCoursesByClassId).mockResolvedValue(courses);

        // Act
        const response = await getClassCourses(token, classId);

        // Assert
        expect(listCoursesByClassId).toHaveBeenCalledWith(
            expect.anything(),
            classId, // a number, not "5": proves the param was coerced
        );
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(courses);
    });

    it("should answer 200 with an empty array when no course is assigned to the class", async () => {
        // Arrange
        vi.mocked(listCoursesByClassId).mockResolvedValue([]);

        // Act
        const response = await getClassCourses(token, classId);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual([]);
    });

    it("should answer 403 when a student tries to read the courses of a class", async () => {
        // Act
        const response = await getClassCourses(studentToken, classId);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(listCoursesByClassId).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await getClassCourses(studentTokenFlagged, classId);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(listCoursesByClassId).not.toHaveBeenCalled();
    });

    it.each([
        { name: "not a number", id: "abc" },
        { name: "zero", id: 0 },
    ])("should answer 400 when the class id is $name", async ({ id }) => {
        // Act
        const response = await getClassCourses(token, id);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(listCoursesByClassId).not.toHaveBeenCalled();
    });

    it("should answer 404 when the class does not exist", async () => {
        // Arrange
        vi.mocked(listCoursesByClassId).mockRejectedValue(
            new ClassNotFoundError(classId),
        );

        // Act
        const response = await getClassCourses(token, classId);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });
});

describe("GET /api/classes/:classId/courses/:courseId/lessons", () => {
    const classId = 5;
    const courseId = 7;
    const lessons: LessonMetadata[] = [
        {
            id: 1,
            courseId,
            title: "Lesson 1",
            position: 1,
            availableFrom: new Date("2026-01-01T00:00:00.000Z"),
        },
        {
            id: 2,
            courseId,
            title: "Lesson 2",
            position: 2,
            availableFrom: null,
        },
    ];

    function getClassCourseLessons(
        jwt: string,
        classIdParam: number | string,
        courseIdParam: number | string,
    ) {
        return app.inject({
            method: "GET",
            url: `/api/classes/${classIdParam}/courses/${courseIdParam}/lessons`,
            headers: { authorization: `Bearer ${jwt}` },
        });
    }

    it("should answer 200 with the lessons of the course for that class", async () => {
        // Arrange
        vi.mocked(adminListCourseLessons).mockResolvedValue(lessons);

        // Act
        const response = await getClassCourseLessons(token, classId, courseId);

        // Assert
        // the service signature is (pool, courseId, classId): easy to swap by mistake
        expect(adminListCourseLessons).toHaveBeenCalledWith(
            expect.anything(),
            courseId,
            classId,
        );
        expect(response.statusCode).toBe(200);
        // Dates are serialized to ISO strings in the JSON body
        expect(response.json()).toEqual(JSON.parse(JSON.stringify(lessons)));
    });

    it("should answer 200 with an empty array when the course has no lessons", async () => {
        // Arrange
        vi.mocked(adminListCourseLessons).mockResolvedValue([]);

        // Act
        const response = await getClassCourseLessons(token, classId, courseId);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual([]);
    });

    it("should answer 403 when a student tries to read the lessons", async () => {
        // Act
        const response = await getClassCourseLessons(
            studentToken,
            classId,
            courseId,
        );

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(adminListCourseLessons).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await getClassCourseLessons(
            studentTokenFlagged,
            classId,
            courseId,
        );

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(adminListCourseLessons).not.toHaveBeenCalled();
    });

    it.each([
        { name: "a class id that is not a number", classId: "abc", courseId },
        { name: "a class id of zero", classId: 0, courseId },
        { name: "a course id that is not a number", classId, courseId: "abc" },
        { name: "a course id of zero", classId, courseId: 0 },
    ])(
        "should answer 400 when the request has $name",
        async ({ classId: classIdParam, courseId: courseIdParam }) => {
            // Act
            const response = await getClassCourseLessons(
                token,
                classIdParam,
                courseIdParam,
            );

            // Assert
            expect(response.statusCode).toBe(400);
            expect(adminListCourseLessons).not.toHaveBeenCalled();
        },
    );

    it.each([
        { error: new ClassNotFoundError(classId) },
        { error: new CourseNotFoundError(courseId) },
    ])(
        "should answer 404 when the service throws $error.name",
        async ({ error }) => {
            // Arrange
            vi.mocked(adminListCourseLessons).mockRejectedValue(error);

            // Act
            const response = await getClassCourseLessons(
                token,
                classId,
                courseId,
            );

            // Assert
            expect(response.statusCode).toBe(404);
            expect(response.json().code).toBe(ErrorCode.NotFound);
        },
    );
});

describe("PUT /api/classes/:classId/lessons/:lessonId/release", () => {
    // distinct on purpose: a swapped argument would be caught
    const classId = 5;
    const lessonId = 9;

    function putRelease(
        jwt: string | null,
        classIdParam: number | string,
        lessonIdParam: number | string,
        payload: object,
    ) {
        return app.inject({
            method: "PUT",
            url: `/api/classes/${classIdParam}/lessons/${lessonIdParam}/release`,
            headers: {
                ...(jwt === null ? {} : { authorization: `Bearer ${jwt}` }),
                "content-type": "application/json",
            },
            payload,
        });
    }

    function buildRelease(availableFrom: Date | null): LessonRelease {
        return { classId, lessonId, availableFrom };
    }

    it("should answer 200 with the release and call the service with a Date when the date is valid", async () => {
        // Arrange
        const availableFrom = new Date("2030-01-15T09:30:00Z");
        vi.mocked(setLessonRelease).mockResolvedValue(
            buildRelease(availableFrom),
        );

        // Act
        const response = await putRelease(token, classId, lessonId, {
            availableFrom: "2030-01-15T09:30:00Z",
        });

        // Assert
        // the service signature is (pool, classId, lessonId, date)
        expect(setLessonRelease).toHaveBeenCalledWith(
            expect.anything(),
            classId,
            lessonId,
            availableFrom,
        );
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({
            classId,
            lessonId,
            availableFrom: "2030-01-15T09:30:00.000Z",
        });
    });

    it("should convert a date with a timezone offset to the same instant", async () => {
        // Arrange
        const instant = new Date("2030-01-15T09:30:00Z");
        vi.mocked(setLessonRelease).mockResolvedValue(buildRelease(instant));

        // Act
        const response = await putRelease(token, classId, lessonId, {
            availableFrom: "2030-01-15T10:30:00+01:00",
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(setLessonRelease).toHaveBeenCalledWith(
            expect.anything(),
            classId,
            lessonId,
            instant,
        );
    });

    it("should answer 200 and ask the service to remove the release when the date is null", async () => {
        // Arrange
        vi.mocked(setLessonRelease).mockResolvedValue(buildRelease(null));

        // Act
        const response = await putRelease(token, classId, lessonId, {
            availableFrom: null,
        });

        // Assert
        expect(setLessonRelease).toHaveBeenCalledWith(
            expect.anything(),
            classId,
            lessonId,
            null,
        );
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({
            classId,
            lessonId,
            availableFrom: null,
        });
    });

    it("should answer 401 when there is no token", async () => {
        // Act
        const response = await putRelease(null, classId, lessonId, {
            availableFrom: null,
        });

        // Assert
        expect(response.statusCode).toBe(401);
        expect(response.json().code).toBe(ErrorCode.Unauthorized);
        expect(setLessonRelease).not.toHaveBeenCalled();
    });

    it("should answer 403 when a student tries to set a release date", async () => {
        // Act
        const response = await putRelease(studentToken, classId, lessonId, {
            availableFrom: null,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(setLessonRelease).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await putRelease(
            studentTokenFlagged,
            classId,
            lessonId,
            { availableFrom: null },
        );

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(setLessonRelease).not.toHaveBeenCalled();
    });

    it.each([
        { name: "no availableFrom", body: {} },
        { name: "an empty string", body: { availableFrom: "" } },
        { name: "free text", body: { availableFrom: "tomorrow" } },
        { name: "a date without time", body: { availableFrom: "2030-01-15" } },
        {
            name: "a date-time without timezone offset",
            body: { availableFrom: "2030-01-15T09:30:00" },
        },
        {
            name: "a calendar date that does not exist",
            body: { availableFrom: "2030-02-30T09:30:00Z" },
        },
        { name: "a number", body: { availableFrom: 1894786200 } },
        {
            name: "an unknown extra property",
            body: { availableFrom: null, extra: true },
        },
    ])("should answer 400 when the body has $name", async ({ body }) => {
        // Act
        const response = await putRelease(token, classId, lessonId, body);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(setLessonRelease).not.toHaveBeenCalled();
    });

    it.each([
        { name: "a class id that is not a number", classId: "abc", lessonId },
        { name: "a class id of zero", classId: 0, lessonId },
        { name: "a lesson id that is not a number", classId, lessonId: "abc" },
        { name: "a lesson id of zero", classId, lessonId: 0 },
    ])(
        "should answer 400 when the request has $name",
        async ({ classId: classIdParam, lessonId: lessonIdParam }) => {
            // Act
            const response = await putRelease(
                token,
                classIdParam,
                lessonIdParam,
                { availableFrom: null },
            );

            // Assert
            expect(response.statusCode).toBe(400);
            expect(setLessonRelease).not.toHaveBeenCalled();
        },
    );

    it.each([
        { error: new ClassNotFoundError(classId) },
        { error: new LessonNotFoundError(lessonId) },
        { error: new CourseNotAssignedError(7, classId) },
    ])(
        "should answer 404 when the service throws $error.name",
        async ({ error }) => {
            // Arrange
            vi.mocked(setLessonRelease).mockRejectedValue(error);

            // Act
            const response = await putRelease(token, classId, lessonId, {
                availableFrom: null,
            });

            // Assert
            expect(response.statusCode).toBe(404);
            expect(response.json().code).toBe(ErrorCode.NotFound);
        },
    );
});
