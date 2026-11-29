import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import {
    listStudentCourses,
    studentListCourseLessons,
} from "../../src/courses/course-service";
import {
    CourseNotAssignedError,
    CourseNotFoundError,
} from "../../src/courses/course-error";
import { ClassNotAssignedError } from "../../src/classes/class-error";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import type { Course, CourseWithLessons } from "../../src/courses/course-types";

// only the two student functions are fake: the other routes keep the real service
vi.mock("../../src/courses/course-service", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../src/courses/course-service")>()),
    listStudentCourses: vi.fn(),
    studentListCourseLessons: vi.fn(),
}));

const STUDENT_ID = 42; // different from every id used in the URLs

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

const COURSES: Course[] = [
    { id: 3, title: "Algebra", description: "Numbers and letters" },
    { id: 4, title: "PHP", description: null },
];

const COURSE_WITH_LESSONS: CourseWithLessons = {
    id: 3,
    title: "Algebra",
    description: "Numbers and letters",
    lessons: [
        { id: 10, courseId: 3, title: "Variables", position: 1, availableFrom: null },
        { id: 11, courseId: 3, title: "Equations", position: 2, availableFrom: null },
    ],
};

let app: ReturnType<typeof buildApp>;
let adminToken: string;
let studentToken: string;
let studentTokenFlagged: string;

beforeEach(async () => {
    vi.clearAllMocks();
    app = buildApp({} as Pool, {} as Db, CONFIG, false);
    await app.ready();
    adminToken = app.jwt.sign({ sub: "1", role: Role.Admin, mustChangePassword: false });
    studentToken = app.jwt.sign({ sub: String(STUDENT_ID), role: Role.Student, mustChangePassword: false });
    studentTokenFlagged = app.jwt.sign({ sub: String(STUDENT_ID), role: Role.Student, mustChangePassword: true });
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

describe("GET /api/me/courses", () => {
    const url = "/api/me/courses";

    it("should answer 200 with the courses of the student of the token", async () => {
        // Arrange
        vi.mocked(listStudentCourses).mockResolvedValue(COURSES);

        // Act
        const response = await get(studentToken, url);

        // Assert
        expect(listStudentCourses).toHaveBeenCalledWith(expect.anything(), STUDENT_ID);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(COURSES);
    });

    it("should answer 200 with an empty list when the student has no class", async () => {
        // Arrange
        vi.mocked(listStudentCourses).mockResolvedValue([]);

        // Act
        const response = await get(studentToken, url);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual([]);
    });

    it("should answer 401 without a token", async () => {
        // Act
        const response = await get(null, url);

        // Assert
        expect(response.statusCode).toBe(401);
        expect(response.json().code).toBe(ErrorCode.Unauthorized);
        expect(listStudentCourses).not.toHaveBeenCalled();
    });

    it("should answer 403 to an admin: this route is for students", async () => {
        // Act
        const response = await get(adminToken, url);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(listStudentCourses).not.toHaveBeenCalled();
    });

    it("should answer 403 when the student must change their password first", async () => {
        // Act
        const response = await get(studentTokenFlagged, url);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(listStudentCourses).not.toHaveBeenCalled();
    });
});

describe("GET /api/me/courses/:courseId", () => {
    it("should answer 200 with the course and its lessons, for the student of the token", async () => {
        // Arrange
        vi.mocked(studentListCourseLessons).mockResolvedValue(COURSE_WITH_LESSONS);

        // Act
        const response = await get(studentToken, "/api/me/courses/3");

        // Assert
        expect(studentListCourseLessons).toHaveBeenCalledWith(expect.anything(), STUDENT_ID, 3);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(COURSE_WITH_LESSONS);
    });

    it.each([
        ["the student has no class", new ClassNotAssignedError(STUDENT_ID)],
        ["the course does not exist", new CourseNotFoundError(3)],
        ["the course is not assigned to the class", new CourseNotAssignedError(3, 7)],
    ])("should answer 404 when %s", async (_case, error) => {
        // Arrange
        vi.mocked(studentListCourseLessons).mockRejectedValue(error);

        // Act
        const response = await get(studentToken, "/api/me/courses/3");

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it.each([["0"], ["abc"], ["-1"]])("should answer 400 when the course id is %s", async (courseId) => {
        // Act
        const response = await get(studentToken, `/api/me/courses/${courseId}`);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(studentListCourseLessons).not.toHaveBeenCalled();
    });

    it("should answer 401 without a token", async () => {
        // Act
        const response = await get(null, "/api/me/courses/3");

        // Assert
        expect(response.statusCode).toBe(401);
        expect(studentListCourseLessons).not.toHaveBeenCalled();
    });

    it("should answer 403 to an admin", async () => {
        // Act
        const response = await get(adminToken, "/api/me/courses/3");

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(studentListCourseLessons).not.toHaveBeenCalled();
    });
});
