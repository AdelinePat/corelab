import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import {
    createCourse,
    getCourseById,
    listAllActiveCourses,
} from "../../src/courses/course-service";
import { CourseNotFoundError } from "../../src/courses/course-error";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import type { Course } from "../../src/courses/course-types";

vi.mock("../../src/courses/course-service", () => ({
    listAllActiveCourses: vi.fn(),
    getCourseById: vi.fn(),
    createCourse: vi.fn(),
    assignCoursesToClass: vi.fn(),
    removeCoursesFromClass: vi.fn(),
    listCoursesByClassId: vi.fn(),
    adminListCourseLessons: vi.fn(),
}));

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

const courses: Course[] = [
    { id: 1, title: "Algebra", description: "Intro to algebra" },
    { id: 2, title: "Geometry", description: null },
];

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

describe("GET /api/courses", () => {
    function getCoursesRequest(jwt: string) {
        return app.inject({
            method: "GET",
            url: "/api/courses",
            headers: { authorization: `Bearer ${jwt}` },
        });
    }

    it("should answer 200 with the active courses", async () => {
        // Arrange
        vi.mocked(listAllActiveCourses).mockResolvedValue(courses);

        // Act
        const response = await getCoursesRequest(token);

        // Assert
        expect(listAllActiveCourses).toHaveBeenCalledWith(expect.anything());
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(courses);
    });

    it("should answer 200 with an empty array when no course exists", async () => {
        // Arrange
        vi.mocked(listAllActiveCourses).mockResolvedValue([]);

        // Act
        const response = await getCoursesRequest(token);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual([]);
    });

    it("should answer 403 when a student tries to list the courses", async () => {
        // Act
        const response = await getCoursesRequest(studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(listAllActiveCourses).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await getCoursesRequest(studentTokenFlagged);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(listAllActiveCourses).not.toHaveBeenCalled();
    });
});

describe("GET /api/courses/:courseId", () => {
    const courseId = 1;

    function getCourseRequest(jwt: string, id: number | string) {
        return app.inject({
            method: "GET",
            url: `/api/courses/${id}`,
            headers: { authorization: `Bearer ${jwt}` },
        });
    }

    it("should answer 200 with the course when it exists", async () => {
        // Arrange
        vi.mocked(getCourseById).mockResolvedValue(courses[0]);

        // Act
        const response = await getCourseRequest(token, courseId);

        // Assert
        // this route has no schema, so the id reaches the service as a string:
        // only the pool is asserted here, not the type of the id
        expect(getCourseById).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
        );
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(courses[0]);
    });

    it("should answer 403 when a student tries to read a course", async () => {
        // Act
        const response = await getCourseRequest(studentToken, courseId);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(getCourseById).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await getCourseRequest(studentTokenFlagged, courseId);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(getCourseById).not.toHaveBeenCalled();
    });

    it("should answer 404 when the course does not exist", async () => {
        // Arrange
        vi.mocked(getCourseById).mockRejectedValue(
            new CourseNotFoundError(courseId),
        );

        // Act
        const response = await getCourseRequest(token, courseId);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });
});

describe("POST /api/courses", () => {
    function createCourseRequest(
        jwt: string,
        body: { title: string; description?: string },
    ) {
        return app.inject({
            method: "POST",
            url: "/api/courses",
            headers: { authorization: `Bearer ${jwt}` },
            payload: body,
        });
    }

    it("should answer 201 when the course is successfully created", async () => {
        // Arrange
        const newCourse = {
            title: "New course",
            description: "A course description",
        };
        const createdCourse = {
            id: 3,
            ...newCourse,
        };

        vi.mocked(createCourse).mockResolvedValue(createdCourse);

        // Act
        const response = await createCourseRequest(token, newCourse);

        // Assert
        expect(createCourse).toHaveBeenCalledOnce();
        expect(createCourse).toHaveBeenCalledWith(expect.anything(), newCourse);
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(createdCourse);
    });

    it("should use null as the description when it is omitted", async () => {
        // Arrange
        const newCourse = {
            title: "Course without description",
        };
        const createdCourse = {
            id: 4,
            title: newCourse.title,
            description: null,
        };

        vi.mocked(createCourse).mockResolvedValue(createdCourse);

        // Act
        const response = await createCourseRequest(token, newCourse);

        // Assert
        expect(createCourse).toHaveBeenCalledWith(expect.anything(), {
            title: newCourse.title,
            description: null,
        });
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(createdCourse);
    });

    it("should answer 403 when a student tries to create a course", async () => {
        // Act
        const response = await createCourseRequest(studentToken, {
            title: "New course",
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(createCourse).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role", async () => {
        // Act
        const response = await createCourseRequest(studentTokenFlagged, {
            title: "New course",
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(createCourse).not.toHaveBeenCalled();
    });

    it("should answer 400 when the title is missing", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/courses",
            headers: { authorization: `Bearer ${token}` },
            payload: {
                description: "A course description",
            },
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(createCourse).not.toHaveBeenCalled();
    });

    it("should answer 400 when the title is empty", async () => {
        // Act
        const response = await createCourseRequest(token, {
            title: "",
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(createCourse).not.toHaveBeenCalled();
    });
});
