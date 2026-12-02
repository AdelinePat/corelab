import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import { submitExam } from "../../src/exams/exam-service";
import { emailNotification } from "../../src/notifications/notification-email";
import { ExamNotFoundError } from "../../src/exams/exam-error";
import { Role } from "../../src/users/user-types";
import { FakeMailer } from "../helpers/fake-mailer";

vi.mock("../../src/exams/exam-service", () => ({
    changeExamPassThreshold: vi.fn(),
    getExamForAdmin: vi.fn(),
    getExamForStudent: vi.fn(),
    getLatestExamForAdmin: vi.fn(),
    getLatestExamForStudent: vi.fn(),
    importExamFromCsv: vi.fn(),
    listExams: vi.fn(),
    submitExam: vi.fn(),
}));
vi.mock("../../src/notifications/notification-email", () => ({
    emailNotification: vi.fn(),
}));

const CONFIG = { jwt: { secret: "abcdefghijklmnopqrstuvwxyz1234567890" } };
const RESULT = { attemptId: 99, examId: 8, score: 2, maxScore: 2, passThreshold: 2, passed: true };

let app: ReturnType<typeof buildApp>;
let mail: ReturnType<FakeMailer["context"]>;
let studentToken: string;

beforeEach(async () => {
    vi.clearAllMocks();
    mail = new FakeMailer().context();
    app = buildApp({} as Pool, {} as Db, CONFIG, false, mail);
    await app.ready();
    studentToken = app.jwt.sign({ sub: "5", role: Role.Student, mustChangePassword: false });
});

afterEach(async () => {
    await app.close();
});

function submit() {
    return app.inject({
        method: "POST",
        url: "/api/me/exams/8/submit",
        headers: { authorization: `Bearer ${studentToken}` },
        payload: { answers: [{ questionId: 1, choiceIds: [10] }] },
    });
}

describe("POST /api/me/exams/:examId/submit: the result by email", () => {
    it("should email the result to the student of the token", async () => {
        // Arrange
        vi.mocked(submitExam).mockResolvedValue(RESULT as never);

        // Act
        const response = await submit();

        // Assert
        expect(response.statusCode).toBe(201);
        expect(emailNotification).toHaveBeenCalledWith(
            expect.anything(),
            mail,
            5,
            expect.objectContaining({ type: "exam.passed", score: 2, maxScore: 2 }),
        );
    });

    it("should email nothing when the submission is refused", async () => {
        // Arrange
        vi.mocked(submitExam).mockRejectedValue(new ExamNotFoundError(8));

        // Act
        await submit();

        // Assert
        expect(emailNotification).not.toHaveBeenCalled();
    });
});
