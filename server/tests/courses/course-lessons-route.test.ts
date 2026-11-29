import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import { listCourseLessons } from "../../src/courses/course-service";
import { CourseNotFoundError } from "../../src/courses/course-error";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import type { Lesson } from "../../src/lessons/lesson-types";

// only listCourseLessons is fake: the other routes of the app keep the real service
vi.mock("../../src/courses/course-service", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../src/courses/course-service")>()),
    listCourseLessons: vi.fn(),
}));

const CONFIG = {
    server: { host: "localhost", port: 1000 },
    jwt: { secret: "abcdefghijklmnopqrstuvwxyz1234567890" },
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

const LESSONS: Lesson[] = [
    { id: 1, courseId: 3, title: "First", position: 1 },
    { id: 2, courseId: 3, title: "Second", position: 2 },
];

let app: ReturnType<typeof buildApp>;
let adminToken: string;
let studentToken: string;

beforeEach(async () => {
    vi.clearAllMocks();
    app = buildApp({} as Pool, {} as Db, CONFIG, false);
    await app.ready();
    adminToken = app.jwt.sign({ sub: "1", role: Role.Admin, mustChangePassword: false });
    studentToken = app.jwt.sign({ sub: "2", role: Role.Student, mustChangePassword: false });
});

afterEach(async () => {
    await app.close();
});

function getLessons(courseId: string | number, token?: string) {
    return app.inject({
        method: "GET",
        url: `/api/courses/${courseId}/lessons`,
        headers: token ? { authorization: `Bearer ${token}` } : {},
    });
}

describe("GET /api/courses/:courseId/lessons", () => {
    it("should answer 200 with the lessons of the course", async () => {
        // Arrange
        vi.mocked(listCourseLessons).mockResolvedValue(LESSONS);

        // Act
        const response = await getLessons(3, adminToken);

        // Assert
        expect(listCourseLessons).toHaveBeenCalledWith(expect.anything(), 3);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(LESSONS);
    });

    it("should answer 200 with an empty list for a course without lessons", async () => {
        // Arrange
        vi.mocked(listCourseLessons).mockResolvedValue([]);

        // Act
        const response = await getLessons(3, adminToken);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual([]);
    });

    it("should answer 404 when the course does not exist", async () => {
        // Arrange
        vi.mocked(listCourseLessons).mockRejectedValue(new CourseNotFoundError(999));

        // Act
        const response = await getLessons(999, adminToken);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it.each([["0"], ["abc"], ["-1"]])("should answer 400 when the course id is %s", async (courseId) => {
        // Act
        const response = await getLessons(courseId, adminToken);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(listCourseLessons).not.toHaveBeenCalled();
    });

    it("should answer 403 to a student", async () => {
        // Act
        const response = await getLessons(3, studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(listCourseLessons).not.toHaveBeenCalled();
    });

    it("should answer 401 without a token", async () => {
        // Act
        const response = await getLessons(3);

        // Assert
        expect(response.statusCode).toBe(401);
        expect(listCourseLessons).not.toHaveBeenCalled();
    });
});
