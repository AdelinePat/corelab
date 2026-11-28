import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import FormData from "form-data";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp, MAX_UPLOAD_BYTES } from "../../src/app";
import { MAX_PASS_THRESHOLD } from "../../src/exams/exam-types";
import {
    importExamFromCsv,
    changeExamPassThreshold,
    getExamForAdmin,
    getExamForStudent,
    getLatestExamForAdmin,
    getLatestExamForStudent,
    listExams,
    submitExam,
} from "../../src/exams/exam-service";
import {
    DuplicateExamError,
    ExamLessonNotFoundError,
    ExamNotFoundError,
    InvalidAnswersError,
    LessonExamNotFoundError,
} from "../../src/exams/exam-error";
import { ErrorCode } from "../../src/errors/error-code";
import RamError from "../../src/errors/ram-error";
import { Role } from "../../src/users/user-types";
import { notificationHub } from "../../src/notifications/notification-hub";

// fake service: here we only test the route (URL, rights, status codes)
vi.mock("../../src/exams/exam-service", () => ({
    importExamFromCsv: vi.fn(),
    changeExamPassThreshold: vi.fn(),
    getExamForAdmin: vi.fn(),
    getExamForStudent: vi.fn(),
    submitExam: vi.fn(),
    getLatestExamForAdmin: vi.fn(),
    getLatestExamForStudent: vi.fn(),
    listExams: vi.fn(),
}));

describe("POST /api/lessons/:lessonId/exam/import", () => {
    let app: ReturnType<typeof buildApp>;
    let token: string;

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

    const lessonId = 12;
    const CSV =
        "question_number;question;choice;is_correct\n" +
        "1;What is PHP?;A programming language;true\n" +
        "1;What is PHP?;A database;false";
    const CREATED_EXAM = {
        examId: 8,
        lessonId,
        version: 1,
        passThreshold: 70,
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
    });

    afterEach(async () => {
        await app.close();
    });

    type UploadOptions = {
        fields?: Record<string, string>; // form fields are always text
        file?: Buffer | null; // null: send no file at all
        textFile?: string; // send "file" as a plain text field instead of a file part
        lessonId?: number | string;
    };

    function importExamRequest(
        jwt: string | null,
        options: UploadOptions = {},
    ) {
        const {
            fields = { title: "PHP basics", passThreshold: "70" },
            file = Buffer.from(CSV),
            textFile,
            lessonId: id = lessonId,
        } = options;

        const form = new FormData();
        for (const [name, value] of Object.entries(fields)) {
            form.append(name, value);
        }
        if (textFile !== undefined) {
            form.append("file", textFile); // no filename: arrives as a string
        } else if (file !== null) {
            form.append("file", file, { filename: "exam.csv" });
        }

        return app.inject({
            method: "POST",
            url: `/api/lessons/${id}/exam/import`,
            // getHeaders() carries the multipart boundary
            headers: {
                ...form.getHeaders(),
                ...(jwt ? { authorization: `Bearer ${jwt}` } : {}),
            },
            payload: form.getBuffer(),
        });
    }

    // The 3rd argument of the service is the csv text
    function csvGivenToService(): string {
        return vi.mocked(importExamFromCsv).mock.calls[0][2];
    }

    // ---------- the case where everything goes well ----------

    it("should answer 201 with the created exam and give the settings and the csv text to the service", async () => {
        // Arrange
        vi.mocked(importExamFromCsv).mockResolvedValue(CREATED_EXAM);

        // Act
        const response = await importExamRequest(token);

        // Assert
        // lessonId and passThreshold reach the service as numbers: the schema converts the text values
        expect(importExamFromCsv).toHaveBeenCalledOnce();
        expect(importExamFromCsv).toHaveBeenCalledWith(
            expect.anything(),
            { lessonId, title: "PHP basics", passThreshold: 70 },
            CSV,
        );
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(CREATED_EXAM);
    });

    it("should decode accented characters as UTF-8", async () => {
        // Arrange
        vi.mocked(importExamFromCsv).mockResolvedValue(CREATED_EXAM);
        const csv =
            "question_number;question;choice;is_correct\n1;Qu'est-ce que PHP ?;Un langage de programmation;true";

        // Act
        await importExamRequest(token, { file: Buffer.from(csv) });

        // Assert
        expect(csvGivenToService()).toBe(csv);
    });

    it("should drop the byte-order mark Excel puts at the start of a UTF-8 file", async () => {
        // Arrange
        vi.mocked(importExamFromCsv).mockResolvedValue(CREATED_EXAM);
        // EF BB BF: 3 invisible bytes meaning "this file is UTF-8"
        const byteOrderMark = Buffer.from([0xef, 0xbb, 0xbf]);
        const file = Buffer.concat([byteOrderMark, Buffer.from(CSV)]);

        // Act
        await importExamRequest(token, { file });

        // Assert
        // a leftover mark would glue an invisible character to the "question_number" header
        expect(csvGivenToService()).toBe(CSV);
    });

    it("should accept the pass threshold bounds (0 and the maximum)", async () => {
        // Arrange
        vi.mocked(importExamFromCsv).mockResolvedValue(CREATED_EXAM);

        // Act
        const lowest = await importExamRequest(token, {
            fields: { title: "PHP basics", passThreshold: "0" },
        });
        const highest = await importExamRequest(token, {
            fields: {
                title: "PHP basics",
                passThreshold: String(MAX_PASS_THRESHOLD),
            },
        });

        // Assert
        expect(lowest.statusCode).toBe(201);
        expect(highest.statusCode).toBe(201);
    });

    // ---------- the cases where something is wrong ----------

    it.each<[string, UploadOptions]>([
        ["the file is missing", { file: null }],
        ["the title is missing", { fields: { passThreshold: "70" } }],
        ["the title is empty", { fields: { title: "", passThreshold: "70" } }],
        [
            "the title is too long",
            { fields: { title: "a".repeat(256), passThreshold: "70" } },
        ],
        ["the passThreshold is missing", { fields: { title: "PHP basics" } }],
        [
            "the passThreshold is negative",
            { fields: { title: "PHP basics", passThreshold: "-1" } },
        ],
        [
            "the passThreshold is above the maximum",
            {
                fields: {
                    title: "PHP basics",
                    passThreshold: String(MAX_PASS_THRESHOLD + 1),
                },
            },
        ],
        [
            "the passThreshold is not an integer",
            { fields: { title: "PHP basics", passThreshold: "70.5" } },
        ],
        [
            "the passThreshold is not a number",
            { fields: { title: "PHP basics", passThreshold: "abc" } },
        ],
        ["the lessonId is not a number", { lessonId: "abc" }],
        ["the lessonId is 0", { lessonId: 0 }],
    ])("should answer 400 when %s", async (_name, options) => {
        // Act
        const response = await importExamRequest(token, options);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 400 when the body is JSON instead of a file upload", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: `/api/lessons/${lessonId}/exam/import`,
            headers: { authorization: `Bearer ${token}` },
            payload: { title: "PHP basics", passThreshold: 70 },
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 415 when 'file' is a plain text field instead of an uploaded file", async () => {
        // Act
        const response = await importExamRequest(token, { textFile: CSV });

        // Assert
        expect(response.statusCode).toBe(415);
        expect(response.json().code).toBe(ErrorCode.UnsupportedMediaType);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 415 when the body is a raw text/csv (the old format)", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: `/api/lessons/${lessonId}/exam/import`,
            headers: {
                authorization: `Bearer ${token}`,
                "content-type": "text/csv",
            },
            payload: CSV,
        });

        // Assert
        expect(response.statusCode).toBe(415);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 415 when the content type is not supported", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: `/api/lessons/${lessonId}/exam/import`,
            headers: {
                authorization: `Bearer ${token}`,
                "content-type": "application/xml",
            },
            payload: "<exam></exam>",
        });

        // Assert
        expect(response.statusCode).toBe(415);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 413 when the file is larger than the upload limit", async () => {
        // Arrange
        const file = Buffer.alloc(MAX_UPLOAD_BYTES + 1, "a");

        // Act
        const response = await importExamRequest(token, { file });

        // Assert
        expect(response.statusCode).toBe(413);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 422 with the row errors when the service throws ValidationFailed", async () => {
        // Arrange
        const rowErrors = [
            { line: 2, message: "question 1 needs at least 2 choices" },
        ];
        vi.mocked(importExamFromCsv).mockRejectedValue(
            new RamError(
                ErrorCode.ValidationFailed,
                "The CSV file is invalid",
                { details: rowErrors },
            ),
        );

        // Act
        const response = await importExamRequest(token);

        // Assert
        expect(response.statusCode).toBe(422);
        expect(response.json()).toEqual({
            code: ErrorCode.ValidationFailed,
            message: "The CSV file is invalid",
            details: rowErrors,
        });
    });

    it("should answer 409 when the file is identical to the current version", async () => {
        // Arrange
        vi.mocked(importExamFromCsv).mockRejectedValue(
            new DuplicateExamError(lessonId, { examId: 7, version: 1 }),
        );

        // Act
        const response = await importExamRequest(token);

        // Assert
        expect(response.statusCode).toBe(409);
        expect(response.json()).toMatchObject({
            code: ErrorCode.Conflict,
            details: { lessonId, examId: 7, version: 1 },
        });
    });

    // ---------- rights ----------

    it("should answer 401 when no token is sent", async () => {
        // Act
        const response = await importExamRequest(null);

        // Assert
        expect(response.statusCode).toBe(401);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 403 when the token belongs to a student", async () => {
        // Arrange
        const studentToken = app.jwt.sign({
            sub: "2",
            role: Role.Student,
            mustChangePassword: false,
        });

        // Act
        const response = await importExamRequest(studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 403 PASSWORD_CHANGE_REQUIRED when the admin has not changed the password yet", async () => {
        // Arrange
        const flaggedToken = app.jwt.sign({
            sub: "1",
            role: Role.Admin,
            mustChangePassword: true,
        });

        // Act
        const response = await importExamRequest(flaggedToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json()).toMatchObject({
            code: ErrorCode.PasswordChangeRequired,
        });
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });
});

describe("PUT /api/exams/:examId", () => {
    let app: ReturnType<typeof buildApp>;
    let token: string;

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

    const UPDATED_EXAM = {
        examId: 8,
        lessonId: 12,
        version: 1,
        title: "PHP basics",
        passThreshold: 85,
        maxScore: 100,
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
    });

    afterEach(async () => {
        await app.close();
    });

    function updateThresholdRequest(
        jwt: string | null,
        body: object = { passThreshold: 85 },
        examId: number | string = 8,
    ) {
        return app.inject({
            method: "PUT",
            url: `/api/exams/${examId}`,
            headers: jwt ? { authorization: `Bearer ${jwt}` } : {},
            payload: body, // an object is sent as JSON
        });
    }

    // ---------- the case where everything goes well ----------

    it("should answer 200 with the updated exam", async () => {
        // Arrange
        vi.mocked(changeExamPassThreshold).mockResolvedValue(UPDATED_EXAM);

        // Act
        const response = await updateThresholdRequest(token);

        // Assert
        // examId reaches the service as a number: the schema converts the URL text
        expect(changeExamPassThreshold).toHaveBeenCalledWith(
            expect.anything(),
            8,
            85,
        );
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(UPDATED_EXAM);
    });

    // ---------- the cases where something is wrong ----------

    it.each<[string, object, number | string]>([
        ["the passThreshold is missing", {}, 8],
        ["the passThreshold is negative", { passThreshold: -1 }, 8],
        [
            "the passThreshold is above the maximum",
            { passThreshold: MAX_PASS_THRESHOLD + 1 },
            8,
        ],
        ["the passThreshold is not an integer", { passThreshold: 70.5 }, 8],
        ["the passThreshold is not a number", { passThreshold: "abc" }, 8],
        ["the examId is not a number", { passThreshold: 85 }, "abc"],
        ["the examId is 0", { passThreshold: 85 }, 0],
    ])("should answer 400 when %s", async (_name, body, examId) => {
        // Act
        const response = await updateThresholdRequest(token, body, examId);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(changeExamPassThreshold).not.toHaveBeenCalled();
    });

    it("should answer 404 when the exam does not exist", async () => {
        // Arrange
        vi.mocked(changeExamPassThreshold).mockRejectedValue(
            new ExamNotFoundError(8),
        );

        // Act
        const response = await updateThresholdRequest(token);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    // ---------- rights ----------

    it("should answer 401 when no token is sent", async () => {
        // Act
        const response = await updateThresholdRequest(null);

        // Assert
        expect(response.statusCode).toBe(401);
        expect(changeExamPassThreshold).not.toHaveBeenCalled();
    });

    it("should answer 403 when the token belongs to a student", async () => {
        // Arrange
        const studentToken = app.jwt.sign({
            sub: "2",
            role: Role.Student,
            mustChangePassword: false,
        });

        // Act
        const response = await updateThresholdRequest(studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(changeExamPassThreshold).not.toHaveBeenCalled();
    });
});

describe("GET /api/exams/:examId and GET /api/me/exams/:examId", () => {
    let app: ReturnType<typeof buildApp>;
    let adminToken: string;
    let studentToken: string;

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

    const EXAM = {
        examId: 8,
        lessonId: 12,
        version: 1,
        title: "PHP basics",
        passThreshold: 70,
        maxScore: 100,
    };
    const ADMIN_EXAM = {
        ...EXAM,
        questions: [
            {
                questionId: 1,
                prompt: "What is PHP?",
                choices: [
                    {
                        choiceId: 1,
                        label: "A programming language",
                        isCorrect: true,
                    },
                    { choiceId: 2, label: "A database", isCorrect: false },
                ],
            },
        ],
    };
    const STUDENT_EXAM = {
        ...EXAM,
        questions: [
            {
                questionId: 1,
                prompt: "What is PHP?",
                choices: [
                    { choiceId: 1, label: "A programming language" },
                    { choiceId: 2, label: "A database" },
                ],
            },
        ],
    };

    beforeEach(async () => {
        vi.clearAllMocks();
        app = buildApp({} as Pool, {} as Db, CONFIG, false);
        await app.ready();
        adminToken = app.jwt.sign({
            sub: "1",
            role: Role.Admin,
            mustChangePassword: false,
        });
        studentToken = app.jwt.sign({
            sub: "5",
            role: Role.Student,
            mustChangePassword: false,
        });
    });

    afterEach(async () => {
        await app.close();
    });

    function getRequest(url: string, jwt: string | null) {
        return app.inject({
            method: "GET",
            url,
            headers: jwt ? { authorization: `Bearer ${jwt}` } : {},
        });
    }

    // ---------- admin route ----------

    it("should answer 200 with the correct answers for an admin", async () => {
        // Arrange
        vi.mocked(getExamForAdmin).mockResolvedValue(ADMIN_EXAM);

        // Act
        const response = await getRequest("/api/exams/8", adminToken);

        // Assert
        expect(getExamForAdmin).toHaveBeenCalledWith(expect.anything(), 8);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(ADMIN_EXAM);
    });

    it.each([["abc"], ["0"]])(
        "should answer 400 when the examId is %s",
        async (examId) => {
            // Act
            const response = await getRequest(
                `/api/exams/${examId}`,
                adminToken,
            );

            // Assert
            expect(response.statusCode).toBe(400);
            expect(getExamForAdmin).not.toHaveBeenCalled();
        },
    );

    it("should answer 404 when the exam does not exist", async () => {
        // Arrange
        vi.mocked(getExamForAdmin).mockRejectedValue(new ExamNotFoundError(8));

        // Act
        const response = await getRequest("/api/exams/8", adminToken);

        // Assert
        expect(response.statusCode).toBe(404);
    });

    it("should answer 403 when a student calls the admin route", async () => {
        // Act
        const response = await getRequest("/api/exams/8", studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(getExamForAdmin).not.toHaveBeenCalled();
    });

    it("should answer 401 on the admin route when no token is sent", async () => {
        // Act
        const response = await getRequest("/api/exams/8", null);

        // Assert
        expect(response.statusCode).toBe(401);
    });

    // ---------- student route ----------

    it("should answer 200 without the answers and use the student id from the token", async () => {
        // Arrange
        vi.mocked(getExamForStudent).mockResolvedValue(STUDENT_EXAM);

        // Act
        const response = await getRequest("/api/me/exams/8", studentToken);

        // Assert
        // 5 is the "sub" of the student token: the id never comes from the URL
        expect(getExamForStudent).toHaveBeenCalledWith(expect.anything(), 5, 8);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(STUDENT_EXAM);
    });

    it("should answer 404 when the student has no access to the exam", async () => {
        // Arrange
        vi.mocked(getExamForStudent).mockRejectedValue(
            new ExamNotFoundError(8),
        );

        // Act
        const response = await getRequest("/api/me/exams/8", studentToken);

        // Assert
        expect(response.statusCode).toBe(404);
    });

    it("should answer 400 on the student route when the examId is not a number", async () => {
        // Act
        const response = await getRequest("/api/me/exams/abc", studentToken);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(getExamForStudent).not.toHaveBeenCalled();
    });

    it("should answer 403 when an admin calls the student route", async () => {
        // Act
        const response = await getRequest("/api/me/exams/8", adminToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(getExamForStudent).not.toHaveBeenCalled();
    });

    it("should answer 401 on the student route when no token is sent", async () => {
        // Act
        const response = await getRequest("/api/me/exams/8", null);

        // Assert
        expect(response.statusCode).toBe(401);
    });
});

describe("POST /api/me/exams/:examId/submit", () => {
    let app: ReturnType<typeof buildApp>;
    let adminToken: string;
    let studentToken: string;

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

    const ANSWERS = [
        { questionId: 1, choiceIds: [1, 2] },
        { questionId: 2, choiceIds: [] },
    ];
    const RESULT = {
        attemptId: 42,
        examId: 8,
        score: 750,
        maxScore: 1000,
        passThreshold: 700,
        passed: true,
    };

    beforeEach(async () => {
        vi.clearAllMocks();
        app = buildApp({} as Pool, {} as Db, CONFIG, false);
        await app.ready();
        adminToken = app.jwt.sign({
            sub: "1",
            role: Role.Admin,
            mustChangePassword: false,
        });
        studentToken = app.jwt.sign({
            sub: "5",
            role: Role.Student,
            mustChangePassword: false,
        });
    });

    afterEach(async () => {
        await app.close();
    });

    function submitRequest(
        jwt: string | null,
        body: object = { answers: ANSWERS },
        examId: number | string = 8,
    ) {
        return app.inject({
            method: "POST",
            url: `/api/me/exams/${examId}/submit`,
            headers: jwt ? { authorization: `Bearer ${jwt}` } : {},
            payload: body, // an object is sent as JSON
        });
    }

    // ---------- the case where everything goes well ----------

    it("should answer 201 with the result and use the student id from the token", async () => {
        // Arrange
        vi.mocked(submitExam).mockResolvedValue(RESULT);

        // Act
        const response = await submitRequest(studentToken);

        // Assert
        // 5 is the "sub" of the student token: the id never comes from the body or the URL
        expect(submitExam).toHaveBeenCalledWith(
            expect.anything(),
            5,
            8,
            ANSWERS,
        );
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(RESULT);
    });

    it("should send an exam.passed notification to the student when the exam is passed", async () => {
        // Arrange
        vi.mocked(submitExam).mockResolvedValue(RESULT);
        const sendSpy = vi.spyOn(notificationHub, "sendToUser");

        // Act
        await submitRequest(studentToken);

        // Assert
        expect(sendSpy).toHaveBeenCalledWith(5, {
            type: "exam.passed",
            examId: 8,
            score: 750,
            maxScore: 1000,
            passThreshold: 700,
        });
        sendSpy.mockRestore();
    });

    it("should send an exam.failed notification to the student when the exam is failed", async () => {
        // Arrange
        vi.mocked(submitExam).mockResolvedValue({
            ...RESULT,
            score: 400,
            passed: false,
        });
        const sendSpy = vi.spyOn(notificationHub, "sendToUser");

        // Act
        await submitRequest(studentToken);

        // Assert
        expect(sendSpy).toHaveBeenCalledWith(
            5,
            expect.objectContaining({ type: "exam.failed", score: 400 }),
        );
        sendSpy.mockRestore();
    });

    it("should not send any notification when the submission is refused", async () => {
        // Arrange
        vi.mocked(submitExam).mockRejectedValue(new ExamNotFoundError(8));
        const sendSpy = vi.spyOn(notificationHub, "sendToUser");

        // Act
        const response = await submitRequest(studentToken);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(sendSpy).not.toHaveBeenCalled();
        sendSpy.mockRestore();
    });

    it("should accept an empty list of answers", async () => {
        // Arrange
        vi.mocked(submitExam).mockResolvedValue({
            ...RESULT,
            score: 0,
            passed: false,
        });

        // Act
        const response = await submitRequest(studentToken, { answers: [] });

        // Assert
        expect(response.statusCode).toBe(201);
    });

    // ---------- the cases where something is wrong ----------

    it.each<[string, object, number | string]>([
        ["the answers are missing", {}, 8],
        ["the answers are not a list", { answers: "abc" }, 8],
        ["a questionId is missing", { answers: [{ choiceIds: [1] }] }, 8],
        [
            "a questionId is 0",
            { answers: [{ questionId: 0, choiceIds: [1] }] },
            8,
        ],
        [
            "a choice is ticked twice",
            { answers: [{ questionId: 1, choiceIds: [1, 1] }] },
            8,
        ],
        ["the body has an unknown field", { answers: [], userId: 2 }, 8],
        ["the examId is not a number", { answers: ANSWERS }, "abc"],
    ])("should answer 400 when %s", async (_name, body, examId) => {
        // Act
        const response = await submitRequest(studentToken, body, examId);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(submitExam).not.toHaveBeenCalled();
    });

    it("should answer 404 when the student has no access to the exam", async () => {
        // Arrange
        vi.mocked(submitExam).mockRejectedValue(new ExamNotFoundError(8));

        // Act
        const response = await submitRequest(studentToken);

        // Assert
        expect(response.statusCode).toBe(404);
    });

    it("should answer 422 with the problems when an id does not belong to the exam", async () => {
        // Arrange
        const problems = [
            {
                questionId: 1,
                choiceId: 999,
                reason: "choice not in this question",
            },
        ];
        vi.mocked(submitExam).mockRejectedValue(
            new InvalidAnswersError(problems),
        );

        // Act
        const response = await submitRequest(studentToken);

        // Assert
        expect(response.statusCode).toBe(422);
        expect(response.json()).toMatchObject({
            code: ErrorCode.ValidationFailed,
            details: problems,
        });
    });

    // ---------- rights ----------

    it("should answer 403 when an admin submits an exam", async () => {
        // Act
        const response = await submitRequest(adminToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(submitExam).not.toHaveBeenCalled();
    });

    it("should answer 401 when no token is sent", async () => {
        // Act
        const response = await submitRequest(null);

        // Assert
        expect(response.statusCode).toBe(401);
        expect(submitExam).not.toHaveBeenCalled();
    });
});

describe("GET /api/lessons/:lessonId/exam and GET /api/me/lessons/:lessonId/exam", () => {
    let app: ReturnType<typeof buildApp>;
    let adminToken: string;
    let studentToken: string;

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

    const EXAM = {
        examId: 8,
        lessonId: 12,
        version: 2,
        title: "PHP basics",
        passThreshold: 7,
        maxScore: 10,
    };
    const ADMIN_EXAM = {
        ...EXAM,
        questions: [
            {
                questionId: 1,
                prompt: "What is PHP?",
                choices: [
                    {
                        choiceId: 1,
                        label: "A programming language",
                        isCorrect: true,
                    },
                    { choiceId: 2, label: "A database", isCorrect: false },
                ],
            },
        ],
    };
    const STUDENT_EXAM = {
        ...EXAM,
        questions: [
            {
                questionId: 1,
                prompt: "What is PHP?",
                choices: [
                    { choiceId: 1, label: "A programming language" },
                    { choiceId: 2, label: "A database" },
                ],
            },
        ],
    };

    beforeEach(async () => {
        vi.clearAllMocks();
        app = buildApp({} as Pool, {} as Db, CONFIG, false);
        await app.ready();
        adminToken = app.jwt.sign({
            sub: "1",
            role: Role.Admin,
            mustChangePassword: false,
        });
        studentToken = app.jwt.sign({
            sub: "5",
            role: Role.Student,
            mustChangePassword: false,
        });
    });

    afterEach(async () => {
        await app.close();
    });

    function getRequest(url: string, jwt: string | null) {
        return app.inject({
            method: "GET",
            url,
            headers: jwt ? { authorization: `Bearer ${jwt}` } : {},
        });
    }

    // ---------- admin route ----------

    it("should answer 200 with the current exam and the correct answers for an admin", async () => {
        // Arrange
        vi.mocked(getLatestExamForAdmin).mockResolvedValue(ADMIN_EXAM);

        // Act
        const response = await getRequest("/api/lessons/12/exam", adminToken);

        // Assert
        expect(getLatestExamForAdmin).toHaveBeenCalledWith(
            expect.anything(),
            12,
        );
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(ADMIN_EXAM);
    });

    it.each([["abc"], ["0"]])(
        "should answer 400 when the lessonId is %s",
        async (lessonId) => {
            // Act
            const response = await getRequest(
                `/api/lessons/${lessonId}/exam`,
                adminToken,
            );

            // Assert
            expect(response.statusCode).toBe(400);
            expect(getLatestExamForAdmin).not.toHaveBeenCalled();
        },
    );

    it("should answer 404 when the lesson has no exam", async () => {
        // Arrange
        vi.mocked(getLatestExamForAdmin).mockRejectedValue(
            new LessonExamNotFoundError(12),
        );

        // Act
        const response = await getRequest("/api/lessons/12/exam", adminToken);

        // Assert
        expect(response.statusCode).toBe(404);
    });

    it("should answer 403 when a student calls the admin route", async () => {
        // Act
        const response = await getRequest("/api/lessons/12/exam", studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(getLatestExamForAdmin).not.toHaveBeenCalled();
    });

    it("should answer 401 on the admin route when no token is sent", async () => {
        // Act
        const response = await getRequest("/api/lessons/12/exam", null);

        // Assert
        expect(response.statusCode).toBe(401);
    });

    // ---------- student route ----------

    it("should answer 200 without the answers and use the student id from the token", async () => {
        // Arrange
        vi.mocked(getLatestExamForStudent).mockResolvedValue(STUDENT_EXAM);

        // Act
        const response = await getRequest(
            "/api/me/lessons/12/exam",
            studentToken,
        );

        // Assert
        // 5 is the "sub" of the student token: the id never comes from the URL
        expect(getLatestExamForStudent).toHaveBeenCalledWith(
            expect.anything(),
            5,
            12,
        );
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(STUDENT_EXAM);
    });

    it("should answer 404 when the student has no access to the lesson's exam", async () => {
        // Arrange
        vi.mocked(getLatestExamForStudent).mockRejectedValue(
            new LessonExamNotFoundError(12),
        );

        // Act
        const response = await getRequest(
            "/api/me/lessons/12/exam",
            studentToken,
        );

        // Assert
        expect(response.statusCode).toBe(404);
    });

    it("should answer 400 on the student route when the lessonId is not a number", async () => {
        // Act
        const response = await getRequest(
            "/api/me/lessons/abc/exam",
            studentToken,
        );

        // Assert
        expect(response.statusCode).toBe(400);
        expect(getLatestExamForStudent).not.toHaveBeenCalled();
    });

    it("should answer 403 when an admin calls the student route", async () => {
        // Act
        const response = await getRequest(
            "/api/me/lessons/12/exam",
            adminToken,
        );

        // Assert
        expect(response.statusCode).toBe(403);
        expect(getLatestExamForStudent).not.toHaveBeenCalled();
    });

    it("should answer 401 on the student route when no token is sent", async () => {
        // Act
        const response = await getRequest("/api/me/lessons/12/exam", null);

        // Assert
        expect(response.statusCode).toBe(401);
    });
});

describe("GET /api/exams", () => {
    let app: ReturnType<typeof buildApp>;
    let adminToken: string;
    let studentToken: string;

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

    const LIST = [
        {
            examId: 9,
            lessonId: 12,
            version: 2,
            title: "PHP basics",
            passThreshold: 700,
            courseId: 3,
            lessonTitle: "PHP",
            questionCount: 10,
            maxScore: 10,
            isCurrent: true,
            createdAt: new Date("2026-11-20T10:00:00.000Z"),
        },
    ];

    beforeEach(async () => {
        vi.clearAllMocks();
        app = buildApp({} as Pool, {} as Db, CONFIG, false);
        await app.ready();
        adminToken = app.jwt.sign({
            sub: "1",
            role: Role.Admin,
            mustChangePassword: false,
        });
        studentToken = app.jwt.sign({
            sub: "5",
            role: Role.Student,
            mustChangePassword: false,
        });
    });

    afterEach(async () => {
        await app.close();
    });

    function listRequest(url: string, jwt: string | null) {
        return app.inject({
            method: "GET",
            url,
            headers: jwt ? { authorization: `Bearer ${jwt}` } : {},
        });
    }

    it("should answer 200 with every exam when there is no filter", async () => {
        // Arrange
        vi.mocked(listExams).mockResolvedValue(LIST);

        // Act
        const response = await listRequest("/api/exams", adminToken);

        // Assert
        expect(listExams).toHaveBeenCalledWith(expect.anything(), null);
        expect(response.statusCode).toBe(200);
        // dates become ISO strings in the JSON body
        expect(response.json()).toEqual(JSON.parse(JSON.stringify(LIST)));
    });

    it("should give the lessonId of the query string to the service as a number", async () => {
        // Arrange
        vi.mocked(listExams).mockResolvedValue(LIST);

        // Act
        const response = await listRequest(
            "/api/exams?lessonId=12",
            adminToken,
        );

        // Assert
        expect(listExams).toHaveBeenCalledWith(expect.anything(), 12);
        expect(response.statusCode).toBe(200);
    });

    it.each([["lessonId=abc"], ["lessonId=0"], ["foo=1"]])(
        "should answer 400 for the query %s",
        async (query) => {
            // Act
            const response = await listRequest(
                `/api/exams?${query}`,
                adminToken,
            );

            // Assert
            expect(response.statusCode).toBe(400);
            expect(listExams).not.toHaveBeenCalled();
        },
    );

    it("should answer 404 when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(listExams).mockRejectedValue(
            new ExamLessonNotFoundError(999),
        );

        // Act
        const response = await listRequest(
            "/api/exams?lessonId=999",
            adminToken,
        );

        // Assert
        expect(response.statusCode).toBe(404);
    });

    it("should answer 403 for a student: the list contains every exam", async () => {
        // Act
        const response = await listRequest("/api/exams", studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(listExams).not.toHaveBeenCalled();
    });

    it("should answer 401 when no token is sent", async () => {
        // Act
        const response = await listRequest("/api/exams", null);

        // Assert
        expect(response.statusCode).toBe(401);
    });
});
