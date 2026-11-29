import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import { markLessonAsRead } from "../../src/progress/lesson-read-service";
import { LessonHasExamError } from "../../src/progress/lesson-read-error";
import { LessonNotFoundError } from "../../src/lessons/lesson-error";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";

vi.mock("../../src/progress/lesson-read-service", () => ({
    markLessonAsRead: vi.fn(),
}));

const STUDENT_ID = 42;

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

function markAsRead(lessonId: string | number, jwt: string | null) {
    return app.inject({
        method: "POST",
        url: `/api/me/lessons/${lessonId}/read`,
        headers: jwt === null ? {} : { authorization: `Bearer ${jwt}` },
    });
}

describe("POST /api/me/lessons/:lessonId/read", () => {
    it("should answer 200 with the read date, for the student of the token", async () => {
        // Arrange
        vi.mocked(markLessonAsRead).mockResolvedValue({
            lessonId: 5,
            readAt: new Date("2030-01-05T10:00:00Z"),
        });

        // Act
        const response = await markAsRead(5, studentToken);

        // Assert
        expect(markLessonAsRead).toHaveBeenCalledWith(expect.anything(), STUDENT_ID, 5);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({ lessonId: 5, readAt: "2030-01-05T10:00:00.000Z" });
    });

    it("should answer 404 when the student cannot open the lesson", async () => {
        // Arrange
        vi.mocked(markLessonAsRead).mockRejectedValue(new LessonNotFoundError(5));

        // Act
        const response = await markAsRead(5, studentToken);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it("should answer 422 when the lesson has an exam", async () => {
        // Arrange
        vi.mocked(markLessonAsRead).mockRejectedValue(new LessonHasExamError(5));

        // Act
        const response = await markAsRead(5, studentToken);

        // Assert
        expect(response.statusCode).toBe(422);
        expect(response.json().code).toBe(ErrorCode.ValidationFailed);
    });

    it.each([["0"], ["abc"], ["-3"]])("should answer 400 when the lesson id is %s", async (lessonId) => {
        // Act
        const response = await markAsRead(lessonId, studentToken);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(markLessonAsRead).not.toHaveBeenCalled();
    });

    it("should answer 401 without a token", async () => {
        // Act
        const response = await markAsRead(5, null);

        // Assert
        expect(response.statusCode).toBe(401);
        expect(response.json().code).toBe(ErrorCode.Unauthorized);
    });

    it("should answer 403 to an admin: only a student reads lessons", async () => {
        // Act
        const response = await markAsRead(5, adminToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(markLessonAsRead).not.toHaveBeenCalled();
    });

    it("should answer 403 when the student must change their password first", async () => {
        // Act
        const response = await markAsRead(5, studentTokenFlagged);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(markLessonAsRead).not.toHaveBeenCalled();
    });
});
