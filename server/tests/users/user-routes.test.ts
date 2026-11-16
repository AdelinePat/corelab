import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import FormData from "form-data";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp, MAX_UPLOAD_BYTES } from "../../src/app";
import { importUsersFromCsv } from "../../src/users/user-service";
import { ErrorCode } from "../../src/errors/error-code";
import RamError from "../../src/errors/ram-error";
import { Role } from "../../src/users/user-types";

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

    const CSV = "lastname;firstname;email\nSmith;Alice;alice@example.com";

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
    };

    function importUsersRequest(
        jwt: string | null,
        options: UploadOptions = {},
    ) {
        const { fields = {}, file = Buffer.from(CSV), textFile } = options;

        const form = new FormData();
        for (const [name, value] of Object.entries(fields)) {
            form.append(name, value);
        }
        if (textFile !== undefined) {
            form.append("file", textFile); // no filename: arrives as a string
        } else if (file !== null) {
            form.append("file", file, { filename: "users.csv" });
        }

        return app.inject({
            method: "POST",
            url: "/api/users/import",
            // getHeaders() carries the multipart boundary
            headers: {
                ...form.getHeaders(),
                ...(jwt ? { authorization: `Bearer ${jwt}` } : {}),
            },
            payload: form.getBuffer(),
        });
    }

    // The 2nd argument of the service is the csv text
    function csvGivenToService(): string {
        return vi.mocked(importUsersFromCsv).mock.calls[0][1];
    }

    it("should answer 201 with the service result and give the csv text to the service", async () => {
        // Arrange
        const serviceResult = {
            importedCount: 1,
            createdUsers: [{ id: 1, email: "alice@example.com" }],
        };
        vi.mocked(importUsersFromCsv).mockResolvedValue(serviceResult);

        // Act
        const response = await importUsersRequest(token);

        // Assert
        expect(importUsersFromCsv).toHaveBeenCalledOnce();
        expect(importUsersFromCsv).toHaveBeenCalledWith(expect.anything(), CSV);
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(serviceResult);
    });

    it("should decode accented characters as UTF-8", async () => {
        // Arrange
        vi.mocked(importUsersFromCsv).mockResolvedValue({
            importedCount: 0,
            createdUsers: [],
        });
        const csv = "lastname;firstname;email\nDupré;Amélie;amelie@example.com";

        // Act
        await importUsersRequest(token, { file: Buffer.from(csv) });

        // Assert
        expect(csvGivenToService()).toBe(csv);
    });

    it("should drop the byte-order mark Excel puts at the start of a UTF-8 file", async () => {
        // Arrange
        vi.mocked(importUsersFromCsv).mockResolvedValue({
            importedCount: 0,
            createdUsers: [],
        });
        // EF BB BF: 3 invisible bytes meaning "this file is UTF-8"
        const byteOrderMark = Buffer.from([0xef, 0xbb, 0xbf]);
        const file = Buffer.concat([byteOrderMark, Buffer.from(CSV)]);

        // Act
        await importUsersRequest(token, { file });

        // Assert
        // a leftover mark would glue an invisible character to the "lastname" header
        expect(csvGivenToService()).toBe(CSV);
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
        const response = await importUsersRequest(token);

        // Assert
        expect(response.statusCode).toBe(409);
        expect(response.json()).toEqual({
            code: ErrorCode.Conflict,
            message: "A user with the email alice@example.com already exists",
            details: { email: "alice@example.com" },
        });
    });

    it("should answer 422 with the row errors when the service throws ValidationFailed", async () => {
        // Arrange
        const rowErrors = [{ line: 2, message: "invalid email" }];
        vi.mocked(importUsersFromCsv).mockRejectedValue(
            new RamError(
                ErrorCode.ValidationFailed,
                "The CSV file is invalid",
                { details: rowErrors },
            ),
        );

        // Act
        const response = await importUsersRequest(token, {
            file: Buffer.from(
                "lastname;firstname;email\nSmith;Alice;not-an-email",
            ),
        });

        // Assert
        expect(response.statusCode).toBe(422);
        expect(response.json()).toEqual({
            code: ErrorCode.ValidationFailed,
            message: "The CSV file is invalid",
            details: rowErrors,
        });
    });

    it("should answer 400 when the file is missing", async () => {
        // Act: the form has a field, but no file part
        const response = await importUsersRequest(token, {
            fields: { note: "hello" },
            file: null,
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(importUsersFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 415 when 'file' is a plain text field instead of an uploaded file", async () => {
        // Act
        const response = await importUsersRequest(token, { textFile: CSV });

        // Assert
        expect(response.statusCode).toBe(415);
        expect(response.json().code).toBe(ErrorCode.UnsupportedMediaType);
        expect(importUsersFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 400 when the body is JSON instead of a file upload", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: { authorization: `Bearer ${token}` },
            payload: {
                lastname: "Smith",
                firstname: "Alice",
                email: "alice@example.com",
            },
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(importUsersFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 415 when the body is a raw text/csv (the old format)", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: {
                authorization: `Bearer ${token}`,
                "content-type": "text/csv",
            },
            payload: CSV,
        });

        // Assert
        expect(response.statusCode).toBe(415);
        expect(importUsersFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 415 when the content type is not supported", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: "/api/users/import",
            headers: {
                authorization: `Bearer ${token}`,
                "content-type": "application/xml",
            },
            payload: "<users></users>",
        });

        // Assert
        expect(response.statusCode).toBe(415);
    });

    it("should answer 413 when the file is larger than the upload limit", async () => {
        // Arrange
        const file = Buffer.alloc(MAX_UPLOAD_BYTES + 1, "a");

        // Act
        const response = await importUsersRequest(token, { file });

        // Assert
        expect(response.statusCode).toBe(413);
        expect(importUsersFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 401 when no token is sent", async () => {
        // Act
        const response = await importUsersRequest(null);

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
        const response = await importUsersRequest(studentToken);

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
        const response = await importUsersRequest(flaggedToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json()).toMatchObject({
            code: ErrorCode.PasswordChangeRequired,
        });
        expect(importUsersFromCsv).not.toHaveBeenCalled();
    });
});
