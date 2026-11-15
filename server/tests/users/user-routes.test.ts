import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import { buildApp } from "../../src/app";
import { importUsersFromCsv } from "../../src/users/user-service";
import { ErrorCode } from "../../src/errors/error-code";
import RamError from "../../src/errors/ram-error";
import { Role } from "../../src/users/user-types";
import type { Db } from "mongodb";

vi.mock("../../src/users/user-service", () => ({
    importUsersFromCsv: vi.fn(),
}));

describe("POST /api/users/import", () => {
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

    it("should answer 201 with the service result when the CSV is valid", async () => {
        // Arrange
        const serviceResult = {
            importedCount: 1,
            createdUsers: [{ id: 1, email: "alice@example.com" }],
        };
        vi.mocked(importUsersFromCsv).mockResolvedValue(serviceResult);

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: adminHeaders("text/csv"),
            payload: "lastname;firstname;email\nSmith;Alice;alice@example.com",
        });

        // Assert
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(serviceResult);
    });

    it("should answer 409 with only the safe details when the service throws Conflict", async () => {
        // Arrange
        const conflict = new RamError(
            ErrorCode.Conflict,
            "A user with the email alice@example.com already exists",
            {
                cause: new Error("SQL: INSERT INTO users ..."), // internal, must not leak
                details: { email: "alice@example.com" },
            },
        );
        vi.mocked(importUsersFromCsv).mockRejectedValue(conflict);

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: adminHeaders("text/csv"),
            payload: "lastname;firstname;email\nSmith;Alice;alice@example.com",
        });

        // Assert
        expect(response.statusCode).toBe(409);
        expect(response.json()).toEqual({
            code: ErrorCode.Conflict,
            message: "A user with the email alice@example.com already exists",
            details: { email: "alice@example.com" },
        });
    });

    it("should answer 415 when the content type is not supported", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: adminHeaders("application/xml"),
            payload: "<users></users>",
        });

        // Assert
        expect(response.statusCode).toBe(415);
    });

    it("should answer 413 when the body is larger than 1 MB", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: adminHeaders("text/csv"),
            payload: "a".repeat(1_000_001),
        });

        // Assert
        expect(response.statusCode).toBe(413);
    });

    it("should answer 422 with the row errors when the service throws ValidationFailed", async () => {
        // Arrange
        const rowErrors = [{ line: 2, message: "invalid email" }];
        vi.mocked(importUsersFromCsv).mockRejectedValue(
            new RamError(
                ErrorCode.ValidationFailed,
                "The CSV file is invalid",
                {
                    details: rowErrors,
                },
            ),
        );

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: adminHeaders("text/csv"),
            payload: "lastname;firstname;email\nSmith;Alice;not-an-email",
        });

        // Assert
        expect(response.statusCode).toBe(422);
        expect(response.json()).toEqual({
            code: ErrorCode.ValidationFailed,
            message: "The CSV file is invalid",
            details: rowErrors,
        });
    });

    it("should answer 415 when the body is valid JSON", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: adminHeaders("application/json"),
            payload: {
                lastname: "Smith",
                firstname: "Alice",
                email: "alice@example.com",
            },
        });

        // Assert
        expect(response.statusCode).toBe(415);
    });

    it("should answer 401 when no token is sent", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: { "content-type": "text/csv" }, // no authorization header
            payload: "lastname;firstname;email\nSmith;Alice;alice@example.com",
        });

        // Assert
        expect(response.statusCode).toBe(401);
        expect(importUsersFromCsv).not.toHaveBeenCalled();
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
            url: "/api/users/import",
            headers: {
                authorization: `Bearer ${studentToken}`,
                "content-type": "text/csv",
            },
            payload: "lastname;firstname;email\nSmith;Alice;alice@example.com",
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(importUsersFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 403 PASSWORD_CHANGE_REQUIRED when the admin has not changed the password yet", async () => {
        // Arrange
        const flaggedToken = app.jwt.sign({
            sub: "1",
            role: Role.Admin,
            mustChangePassword: true,
        });

        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: {
                authorization: `Bearer ${flaggedToken}`,
                "content-type": "text/csv",
            },
            payload: "lastname;firstname;email\nSmith;Alice;alice@example.com",
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json()).toMatchObject({
            code: ErrorCode.PasswordChangeRequired,
        });
        expect(importUsersFromCsv).not.toHaveBeenCalled();
    });
});
