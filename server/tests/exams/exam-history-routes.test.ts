import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import {
    getExamAttemptDetail,
    getMyExamHistory,
    getStudentExamHistory,
} from "../../src/exams/exam-history-service";
import { ExamAttemptNotFoundError } from "../../src/exams/exam-history-error";
import { UsersDoesNotExistError } from "../../src/users/user-error";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import type { ExamAttemptDetail, ExamHistory } from "../../src/exams/exam-history-types";

vi.mock("../../src/exams/exam-history-service", () => ({
    getMyExamHistory: vi.fn(),
    getStudentExamHistory: vi.fn(),
    getExamAttemptDetail: vi.fn(),
}));

const STUDENT_ID = 42;

const CONFIG = {
    server: { host: "localhost", port: 1000 },
    jwt: { secret: "abcdefghijklmnopqrstuvwxyz1234567890" },
    mysql: { host: "host", database: "mysql-db", user: "mysql-user", password: "mysql-password" },
    mongo: { host: "host", database: "mongo-db", user: "mongo-user", password: "mongo-password" },
};

const SUBMITTED_AT = "2030-01-05T10:00:00.000Z";

const ATTEMPT = {
    id: 99,
    examId: 5,
    examVersion: 1,
    userId: STUDENT_ID,
    score: 1.5,
    maxScore: 2,
    passed: false,
    submittedAt: new Date(SUBMITTED_AT),
};

const HISTORY: ExamHistory = {
    userId: STUDENT_ID,
    courses: [
        {
            id: 3,
            title: "PHP basics",
            lessons: [{ id: 10, title: "Variables", position: 2, attempts: [ATTEMPT] }],
        },
    ],
};

const HISTORY_JSON = {
    userId: STUDENT_ID,
    courses: [
        {
            id: 3,
            title: "PHP basics",
            lessons: [
                { id: 10, title: "Variables", position: 2, attempts: [{ ...ATTEMPT, submittedAt: SUBMITTED_AT }] },
            ],
        },
    ],
};

const DETAIL: ExamAttemptDetail = {
    attempt: ATTEMPT,
    course: { id: 3, title: "PHP basics" },
    lesson: { id: 10, title: "Variables" },
    exam: { examId: 5, title: "Variables - MCQ", version: 1, passThreshold: 2 },
    answersRecorded: true,
    questions: [
        {
            questionId: 1,
            prompt: "Which character starts a variable?",
            choices: [{ choiceId: 10, label: "$", isCorrect: true, selected: true }],
        },
    ],
};

let app: ReturnType<typeof buildApp>;
let adminToken: string;
let studentToken: string;

beforeEach(async () => {
    vi.clearAllMocks();
    app = buildApp({} as Pool, {} as Db, CONFIG, false);
    await app.ready();
    adminToken = app.jwt.sign({ sub: "1", role: Role.Admin, mustChangePassword: false });
    studentToken = app.jwt.sign({ sub: String(STUDENT_ID), role: Role.Student, mustChangePassword: false });
});

afterEach(async () => {
    await app.close();
});

function get(url: string, jwt: string | null) {
    return app.inject({
        method: "GET",
        url,
        headers: jwt === null ? {} : { authorization: `Bearer ${jwt}` },
    });
}

describe("GET /api/me/exam-history", () => {
    it("should answer 200 with the history of the student of the token", async () => {
        // Arrange
        vi.mocked(getMyExamHistory).mockResolvedValue(HISTORY);

        // Act
        const response = await get("/api/me/exam-history", studentToken);

        // Assert
        expect(getMyExamHistory).toHaveBeenCalledWith(expect.anything(), STUDENT_ID, {
            courseId: null,
            lessonId: null,
        });
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(HISTORY_JSON);
    });

    it("should pass the courseId and lessonId filters", async () => {
        // Arrange
        vi.mocked(getMyExamHistory).mockResolvedValue({ userId: STUDENT_ID, courses: [] });

        // Act
        await get("/api/me/exam-history?courseId=3&lessonId=10", studentToken);

        // Assert
        expect(getMyExamHistory).toHaveBeenCalledWith(expect.anything(), STUDENT_ID, {
            courseId: 3,
            lessonId: 10,
        });
    });

    it.each([["courseId=0"], ["lessonId=abc"], ["other=1"]])(
        "should answer 400 for the query %s",
        async (query) => {
            // Act
            const response = await get(`/api/me/exam-history?${query}`, studentToken);

            // Assert
            expect(response.statusCode).toBe(400);
            expect(getMyExamHistory).not.toHaveBeenCalled();
        },
    );

    it("should answer 401 without a token", async () => {
        expect((await get("/api/me/exam-history", null)).statusCode).toBe(401);
    });

    it("should answer 403 to an admin (the admin uses the route with a userId)", async () => {
        // Act
        const response = await get("/api/me/exam-history", adminToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
    });
});

describe("GET /api/users/:userId/exam-history", () => {
    it("should answer 200 with the history of the student", async () => {
        // Arrange
        vi.mocked(getStudentExamHistory).mockResolvedValue(HISTORY);

        // Act
        const response = await get(`/api/users/${STUDENT_ID}/exam-history?courseId=3`, adminToken);

        // Assert
        expect(getStudentExamHistory).toHaveBeenCalledWith(expect.anything(), STUDENT_ID, {
            courseId: 3,
            lessonId: null,
        });
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(HISTORY_JSON);
    });

    it("should answer 404 when the user is not a student", async () => {
        // Arrange
        vi.mocked(getStudentExamHistory).mockRejectedValue(new UsersDoesNotExistError(new Set([5])));

        // Act
        const response = await get("/api/users/5/exam-history", adminToken);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it("should answer 400 when the user id is not valid", async () => {
        expect((await get("/api/users/abc/exam-history", adminToken)).statusCode).toBe(400);
        expect(getStudentExamHistory).not.toHaveBeenCalled();
    });

    it("should answer 403 to a student, even for their own id", async () => {
        // Act
        const response = await get(`/api/users/${STUDENT_ID}/exam-history`, studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(getStudentExamHistory).not.toHaveBeenCalled();
    });
});

describe("GET /api/exam-attempts/:attemptId", () => {
    it("should answer 200 with the detail of the attempt", async () => {
        // Arrange
        vi.mocked(getExamAttemptDetail).mockResolvedValue(DETAIL);

        // Act
        const response = await get("/api/exam-attempts/99", adminToken);

        // Assert
        expect(getExamAttemptDetail).toHaveBeenCalledWith(expect.anything(), 99);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({
            ...DETAIL,
            attempt: { ...ATTEMPT, submittedAt: SUBMITTED_AT },
        });
    });

    it("should answer 404 when the attempt does not exist", async () => {
        // Arrange
        vi.mocked(getExamAttemptDetail).mockRejectedValue(new ExamAttemptNotFoundError(99));

        // Act
        const response = await get("/api/exam-attempts/99", adminToken);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it("should answer 403 to a student: the right answers must not leak", async () => {
        // Act
        const response = await get("/api/exam-attempts/99", studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(getExamAttemptDetail).not.toHaveBeenCalled();
    });
});
