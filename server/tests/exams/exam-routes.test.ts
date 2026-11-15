import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import { importExamFromCsv } from "../../src/exams/exam-service";
import { ErrorCode } from "../../src/errors/error-code";
import RamError from "../../src/errors/ram-error";
import { Role } from "../../src/users/user-types";

// fake service: here we only test the route (URL, rights, status codes)
vi.mock("../../src/exams/exam-service", () => ({
    importExamFromCsv: vi.fn(),
}));

describe("POST /api/exams/import", () => {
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
    const URL =
        "/api/exams/import?lessonId=12&title=PHP%20basics&passThreshold=70";
    const CSV =
        "question_number;question;choice;is_correct\n" +
        "1;What is PHP?;A programming language;true\n" +
        "1;What is PHP?;A database;false";
    const CREATED_EXAM = {
        examId: 8,
        lessonId: 12,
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

    function adminHeaders(contentType: string) {
        return {
            authorization: `Bearer ${token}`,
            "content-type": contentType,
        };
    }

    // ---------- the case where everything goes well ----------

    it("should answer 201 with the created exam when the request is valid", async () => {
        // Arrange
        vi.mocked(importExamFromCsv).mockResolvedValue(CREATED_EXAM);

        // Act
        const response = await app.inject({
            method: "POST",
            url: URL,
            headers: adminHeaders("text/csv"),
            payload: CSV,
        });

        // Assert
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(CREATED_EXAM);
        expect(importExamFromCsv).toHaveBeenCalledWith(
            expect.anything(),
            { lessonId: 12, title: "PHP basics", passThreshold: 70 },
            CSV,
        );
    });

    // ---------- the cases where something is wrong ----------

    it("should answer 400 when lessonId is missing from the query", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/exams/import?title=PHP%20basics&passThreshold=70",
            headers: adminHeaders("text/csv"),
            payload: CSV,
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 400 when passThreshold is above 100", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/exams/import?lessonId=12&title=PHP%20basics&passThreshold=150",
            headers: adminHeaders("text/csv"),
            payload: CSV,
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 415 when the body is not a CSV file", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: URL,
            headers: adminHeaders("application/xml"),
            payload: "<exam></exam>",
        });

        // Assert
        expect(response.statusCode).toBe(415);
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
        const response = await app.inject({
            method: "POST",
            url: URL,
            headers: adminHeaders("text/csv"),
            payload: CSV,
        });

        // Assert
        expect(response.statusCode).toBe(422);
        expect(response.json()).toEqual({
            code: ErrorCode.ValidationFailed,
            message: "The CSV file is invalid",
            details: rowErrors,
        });
    });

    it("should answer 401 when no token is sent", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: URL,
            headers: { "content-type": "text/csv" }, // no authorization header
            payload: CSV,
        });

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
        const response = await app.inject({
            method: "POST",
            url: URL,
            headers: {
                authorization: `Bearer ${studentToken}`,
                "content-type": "text/csv",
            },
            payload: CSV,
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(importExamFromCsv).not.toHaveBeenCalled();
    });
});
