import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import { duplicateLesson } from "../../src/lessons/lesson-duplicate-service";
import {
    AlreadyExistsLessonError,
    LessonNotFoundError,
} from "../../src/lessons/lesson-error";
import { CourseNotFoundError } from "../../src/courses/course-error";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import type { DuplicatedLesson } from "../../src/lessons/lesson-duplicate-types";

vi.mock("../../src/lessons/lesson-duplicate-service", () => ({
    duplicateLesson: vi.fn(),
}));

const CONFIG = {
    server: { host: "localhost", port: 1000 },
    jwt: { secret: "abcdefghijklmnopqrstuvwxyz1234567890" },
    mysql: { host: "host", database: "mysql-db", user: "mysql-user", password: "mysql-password" },
    mongo: { host: "host", database: "mongo-db", user: "mongo-user", password: "mongo-password" },
};

const COPY: DuplicatedLesson = {
    id: 50,
    courseId: 3,
    title: "Variables (copy)",
    position: 4,
    examCopied: true,
};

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

function duplicate(lessonId: number | string, body: unknown, jwt: string | null) {
    return app.inject({
        method: "POST",
        url: `/api/lessons/${lessonId}/duplicate`,
        headers: jwt === null ? {} : { authorization: `Bearer ${jwt}` },
        payload: body as object,
    });
}

describe("POST /api/lessons/:lessonId/duplicate", () => {
    it("should answer 201 with the copy, in the course given in the body", async () => {
        // Arrange
        vi.mocked(duplicateLesson).mockResolvedValue(COPY);

        // Act
        const response = await duplicate(10, { courseId: 3 }, adminToken);

        // Assert
        expect(duplicateLesson).toHaveBeenCalledWith(expect.anything(), expect.anything(), 10, 3);
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(COPY);
    });

    it("should pass no course when the body is empty (copy in the same course)", async () => {
        // Arrange
        vi.mocked(duplicateLesson).mockResolvedValue({ ...COPY, courseId: 1 });

        // Act
        const response = await duplicate(10, {}, adminToken);

        // Assert
        expect(duplicateLesson).toHaveBeenCalledWith(expect.anything(), expect.anything(), 10, undefined);
        expect(response.statusCode).toBe(201);
    });

    it.each([[{ courseId: 0 }], [{ courseId: "abc" }], [{ courseId: 3, title: "x" }]])(
        "should answer 400 for the body %j",
        async (body) => {
            // Act
            const response = await duplicate(10, body, adminToken);

            // Assert
            expect(response.statusCode).toBe(400);
            expect(duplicateLesson).not.toHaveBeenCalled();
        },
    );

    it("should answer 400 when the lesson id is not valid", async () => {
        expect((await duplicate("abc", {}, adminToken)).statusCode).toBe(400);
        expect(duplicateLesson).not.toHaveBeenCalled();
    });

    it("should answer 404 when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(duplicateLesson).mockRejectedValue(new LessonNotFoundError(999));

        // Act
        const response = await duplicate(999, {}, adminToken);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it("should answer 404 when the target course does not exist", async () => {
        // Arrange
        vi.mocked(duplicateLesson).mockRejectedValue(new CourseNotFoundError(999));

        // Act
        const response = await duplicate(10, { courseId: 999 }, adminToken);

        // Assert
        expect(response.statusCode).toBe(404);
    });

    it("should answer 409 when the title was taken in the meantime", async () => {
        // Arrange
        vi.mocked(duplicateLesson).mockRejectedValue(
            new AlreadyExistsLessonError({ courseId: 3, title: "Variables (copy)", position: 4 }),
        );

        // Act
        const response = await duplicate(10, { courseId: 3 }, adminToken);

        // Assert
        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe(ErrorCode.Conflict);
    });

    it("should answer 401 without a token", async () => {
        expect((await duplicate(10, {}, null)).statusCode).toBe(401);
    });

    it("should answer 403 to a student", async () => {
        // Act
        const response = await duplicate(10, {}, studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(duplicateLesson).not.toHaveBeenCalled();
    });
});
