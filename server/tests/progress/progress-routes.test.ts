import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import {
    getClassProgress,
    getMyCourseProgress,
    getMyProgress,
    getStudentProgress,
} from "../../src/progress/progress-service";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import { UsersDoesNotExistError } from "../../src/users/user-error";
import {
    ClassNotAssignedError,
    ClassNotFoundError,
} from "../../src/classes/class-error";
import {
    CourseNotAssignedError,
    CourseNotFoundError,
} from "../../src/courses/course-error";
import type {
    ClassProgress,
    CourseProgress,
    CourseProgressSummary,
    StudentProgress,
} from "../../src/progress/progress-types";

vi.mock("../../src/progress/progress-service", () => ({
    getMyProgress: vi.fn(),
    getMyCourseProgress: vi.fn(),
    getClassProgress: vi.fn(),
    getStudentProgress: vi.fn(),
}));

const ADMIN_ID = 1;
const STUDENT_ID = 42; // different from every id used in the URLs

let app: ReturnType<typeof buildApp>;
let token: string; // admin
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
        sub: String(ADMIN_ID),
        role: Role.Admin,
        mustChangePassword: false,
    });
    studentToken = app.jwt.sign({
        sub: String(STUDENT_ID),
        role: Role.Student,
        mustChangePassword: false,
    });
    studentTokenFlagged = app.jwt.sign({
        sub: String(STUDENT_ID),
        role: Role.Student,
        mustChangePassword: true,
    });
});

afterEach(async () => {
    await app.close();
});

function get(jwt: string | null, url: string) {
    return app.inject({
        method: "GET",
        url,
        headers: jwt === null ? {} : { authorization: `Bearer ${jwt}` },
    });
}

const summary: CourseProgressSummary = {
    courseId: 7,
    title: "Algebra",
    passed: 2,
    total: 3,
    percent: 67,
};

const courseProgress: CourseProgress = {
    ...summary,
    lessons: [
        {
            lessonId: 11,
            title: "Lesson 1",
            position: 1,
            hasExam: true,
            passed: true,
            readAt: null,
            maxScore: 100,
            attemptCount: 2,
            bestScore: 80,
            latestAttempt: {
                score: 60,
                passed: true,
                submittedAt: new Date("2030-01-03T10:00:00Z"),
            },
        },
        {
            lessonId: 12,
            title: "Lesson 2",
            position: 2,
            hasExam: true,
            passed: false,
            readAt: null,
            maxScore: 100,
            attemptCount: 0,
            bestScore: null,
            latestAttempt: null,
        },
        {
            // a lesson without exam, marked as read
            lessonId: 13,
            title: "Lesson 3",
            position: 3,
            hasExam: false,
            passed: true,
            readAt: new Date("2030-01-04T10:00:00Z"),
            maxScore: null, // no exam: no points
            attemptCount: 0,
            bestScore: null,
            latestAttempt: null,
        },
    ],
};

// what the JSON answer looks like: dates are ISO strings
const courseProgressJson = {
    ...courseProgress,
    lessons: [
        {
            ...courseProgress.lessons[0],
            latestAttempt: {
                score: 60,
                passed: true,
                submittedAt: "2030-01-03T10:00:00.000Z",
            },
        },
        courseProgress.lessons[1],
        { ...courseProgress.lessons[2], readAt: "2030-01-04T10:00:00.000Z" },
    ],
};

describe("GET /api/me/progress", () => {
    const url = "/api/me/progress";

    it("should answer 200 with the dashboard of the student", async () => {
        // Arrange
        const dashboard = [
            summary,
            { courseId: 8, title: "Empty", passed: 0, total: 0, percent: null },
        ];
        vi.mocked(getMyProgress).mockResolvedValue(dashboard);

        // Act
        const response = await get(studentToken, url);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(dashboard);
    });

    it("should read the student id from the token, never from the request", async () => {
        // Arrange
        vi.mocked(getMyProgress).mockResolvedValue([]);

        // Act
        const response = await get(studentToken, `${url}?userId=5`);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(getMyProgress).toHaveBeenCalledWith(
            expect.anything(),
            STUDENT_ID,
        );
    });

    it("should answer 200 with an empty array for a student without class", async () => {
        // Arrange
        vi.mocked(getMyProgress).mockResolvedValue([]);

        // Act
        const response = await get(studentToken, url);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual([]);
    });

    it("should answer 401 when there is no token", async () => {
        // Act
        const response = await get(null, url);

        // Assert
        expect(response.statusCode).toBe(401);
        expect(response.json().code).toBe(ErrorCode.Unauthorized);
        expect(getMyProgress).not.toHaveBeenCalled();
    });

    it("should answer 403 when an admin calls a student route", async () => {
        // Act
        const response = await get(token, url);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(getMyProgress).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired when the student did not change the password yet", async () => {
        // Act
        const response = await get(studentTokenFlagged, url);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(getMyProgress).not.toHaveBeenCalled();
    });
});

describe("GET /api/me/courses/:courseId/progress", () => {
    const courseId = 7;
    const url = `/api/me/courses/${courseId}/progress`;

    it("should answer 200 with the course and its lessons, dates as ISO strings", async () => {
        // Arrange
        vi.mocked(getMyCourseProgress).mockResolvedValue(courseProgress);

        // Act
        const response = await get(studentToken, url);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(courseProgressJson);
    });

    it("should call the service with the student of the token and the course of the url", async () => {
        // Arrange
        vi.mocked(getMyCourseProgress).mockResolvedValue(courseProgress);

        // Act
        await get(studentToken, url);

        // Assert
        expect(getMyCourseProgress).toHaveBeenCalledWith(
            expect.anything(),
            STUDENT_ID,
            courseId,
        );
    });

    it.each([
        { name: "not a number", id: "abc" },
        { name: "zero", id: "0" },
        { name: "negative", id: "-3" },
        { name: "a decimal", id: "1.5" },
    ])("should answer 400 when the course id is $name", async ({ id }) => {
        // Act
        const response = await get(
            studentToken,
            `/api/me/courses/${id}/progress`,
        );

        // Assert
        expect(response.statusCode).toBe(400);
        expect(getMyCourseProgress).not.toHaveBeenCalled();
    });

    it.each([
        { error: new CourseNotFoundError(courseId) },
        { error: new CourseNotAssignedError(courseId, 3) },
        { error: new ClassNotAssignedError(STUDENT_ID) },
    ])(
        "should answer 404 when the service throws $error.name",
        async ({ error }) => {
            // Arrange
            vi.mocked(getMyCourseProgress).mockRejectedValue(error);

            // Act
            const response = await get(studentToken, url);

            // Assert
            expect(response.statusCode).toBe(404);
            expect(response.json().code).toBe(ErrorCode.NotFound);
        },
    );

    it("should answer 401 when there is no token", async () => {
        // Act
        const response = await get(null, url);

        // Assert
        expect(response.statusCode).toBe(401);
        expect(response.json().code).toBe(ErrorCode.Unauthorized);
        expect(getMyCourseProgress).not.toHaveBeenCalled();
    });

    it("should answer 403 when an admin calls a student route", async () => {
        // Act
        const response = await get(token, url);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(getMyCourseProgress).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired when the student did not change the password yet", async () => {
        // Act
        const response = await get(studentTokenFlagged, url);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(getMyCourseProgress).not.toHaveBeenCalled();
    });
});

describe("GET /api/classes/:classId/progress", () => {
    const classId = 5;
    const url = `/api/classes/${classId}/progress`;
    const classProgress: ClassProgress = {
        classId,
        className: "Class A",
        students: [
            {
                userId: 9,
                firstname: "Ada",
                lastname: "Lovelace",
                courses: [summary],
            },
            { userId: 10, firstname: "Alan", lastname: "Turing", courses: [] },
        ],
    };

    it("should answer 200 with the progress of the class", async () => {
        // Arrange
        vi.mocked(getClassProgress).mockResolvedValue(classProgress);

        // Act
        const response = await get(token, url);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(classProgress);
    });

    it("should call the service with the class of the url", async () => {
        // Arrange
        vi.mocked(getClassProgress).mockResolvedValue(classProgress);

        // Act
        await get(token, url);

        // Assert
        expect(getClassProgress).toHaveBeenCalledWith(
            expect.anything(),
            classId,
        );
    });

    it.each([
        { name: "not a number", id: "abc" },
        { name: "zero", id: "0" },
        { name: "negative", id: "-3" },
    ])("should answer 400 when the class id is $name", async ({ id }) => {
        // Act
        const response = await get(token, `/api/classes/${id}/progress`);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(getClassProgress).not.toHaveBeenCalled();
    });

    it("should answer 404 when the class does not exist", async () => {
        // Arrange
        vi.mocked(getClassProgress).mockRejectedValue(
            new ClassNotFoundError(classId),
        );

        // Act
        const response = await get(token, url);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it("should answer 401 when there is no token", async () => {
        // Act
        const response = await get(null, url);

        // Assert
        expect(response.statusCode).toBe(401);
        expect(response.json().code).toBe(ErrorCode.Unauthorized);
        expect(getClassProgress).not.toHaveBeenCalled();
    });

    it("should answer 403 when a student asks for the progress of a class", async () => {
        // Act
        const response = await get(studentToken, url);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(getClassProgress).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await get(studentTokenFlagged, url);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(getClassProgress).not.toHaveBeenCalled();
    });
});

describe("GET /api/users/:userId/progress", () => {
    const userId = 9;
    const url = `/api/users/${userId}/progress`;
    const studentProgress: StudentProgress = {
        userId,
        firstname: "Ada",
        lastname: "Lovelace",
        classId: 5,
        courses: [courseProgress],
    };

    it("should answer 200 with the progress of the student, dates as ISO strings", async () => {
        // Arrange
        vi.mocked(getStudentProgress).mockResolvedValue(studentProgress);

        // Act
        const response = await get(token, url);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({
            ...studentProgress,
            courses: [courseProgressJson],
        });
    });

    it("should call the service with the user of the url, not the admin of the token", async () => {
        // Arrange
        vi.mocked(getStudentProgress).mockResolvedValue(studentProgress);

        // Act
        await get(token, url);

        // Assert
        expect(getStudentProgress).toHaveBeenCalledWith(
            expect.anything(),
            userId,
        );
    });

    it("should answer 200 for a student who is not in a class yet", async () => {
        // Arrange
        const withoutClass: StudentProgress = {
            ...studentProgress,
            classId: null,
            courses: [],
        };
        vi.mocked(getStudentProgress).mockResolvedValue(withoutClass);

        // Act
        const response = await get(token, url);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(withoutClass);
    });

    it.each([
        { name: "not a number", id: "abc" },
        { name: "zero", id: "0" },
        { name: "negative", id: "-3" },
    ])("should answer 400 when the user id is $name", async ({ id }) => {
        // Act
        const response = await get(token, `/api/users/${id}/progress`);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(getStudentProgress).not.toHaveBeenCalled();
    });

    it("should answer 404 when the user does not exist or is not a student", async () => {
        // Arrange
        vi.mocked(getStudentProgress).mockRejectedValue(
            new UsersDoesNotExistError(new Set([userId])),
        );

        // Act
        const response = await get(token, url);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it("should answer 401 when there is no token", async () => {
        // Act
        const response = await get(null, url);

        // Assert
        expect(response.statusCode).toBe(401);
        expect(response.json().code).toBe(ErrorCode.Unauthorized);
        expect(getStudentProgress).not.toHaveBeenCalled();
    });

    it("should answer 403 when a student asks for the progress of a user, even their own", async () => {
        // Act
        const response = await get(
            studentToken,
            `/api/users/${STUDENT_ID}/progress`,
        );

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(getStudentProgress).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await get(studentTokenFlagged, url);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(getStudentProgress).not.toHaveBeenCalled();
    });
});
