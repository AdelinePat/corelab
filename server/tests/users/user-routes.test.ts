import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import FormData from "form-data";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp, MAX_UPLOAD_BYTES } from "../../src/app";
import {
    importUsersFromCsv,
    listUsers,
    getMyProfile,
} from "../../src/users/user-service";
import { ErrorCode } from "../../src/errors/error-code";
import RamError from "../../src/errors/ram-error";
import { Role } from "../../src/users/user-types";
import { InviteStatus } from "../../src/auth/password-token-types";

vi.mock("../../src/users/user-service", () => ({
    importUsersFromCsv: vi.fn(),
    getMyProfile: vi.fn(),
    listUsers: vi.fn(),
}));

let app: ReturnType<typeof buildApp>;
let adminToken: string;
let studentToken: string;
let flaggedAdminToken: string;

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
    adminToken = app.jwt.sign({
        sub: "1",
        role: Role.Admin,
        mustChangePassword: false,
    });

    studentToken = app.jwt.sign({
        sub: "2",
        role: Role.Student,
        mustChangePassword: false,
    });

    flaggedAdminToken = app.jwt.sign({
        sub: "1",
        role: Role.Admin,
        mustChangePassword: true,
    });
});

afterEach(async () => {
    await app.close();
});

describe("POST /api/users/import", () => {
    const CSV = "lastname;firstname;email\nSmith;Alice;alice@example.com";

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
            invites: [{ userId: 1, email: "alice@example.com", status: InviteStatus.Sent }],
        };
        vi.mocked(importUsersFromCsv).mockResolvedValue(serviceResult);

        // Act
        const response = await importUsersRequest(adminToken);

        // Assert
        expect(importUsersFromCsv).toHaveBeenCalledOnce();
        expect(importUsersFromCsv).toHaveBeenCalledWith(expect.anything(), CSV, expect.anything());
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(serviceResult);
    });

    it("should decode accented characters as UTF-8", async () => {
        // Arrange
        vi.mocked(importUsersFromCsv).mockResolvedValue({
            importedCount: 0,
            createdUsers: [],
            invites: [],
        });
        const csv = "lastname;firstname;email\nDupré;Amélie;amelie@example.com";

        // Act
        await importUsersRequest(adminToken, { file: Buffer.from(csv) });

        // Assert
        expect(csvGivenToService()).toBe(csv);
    });

    it("should drop the byte-order mark Excel puts at the start of a UTF-8 file", async () => {
        // Arrange
        vi.mocked(importUsersFromCsv).mockResolvedValue({
            importedCount: 0,
            createdUsers: [],
            invites: [],
        });
        // EF BB BF: 3 invisible bytes meaning "this file is UTF-8"
        const byteOrderMark = Buffer.from([0xef, 0xbb, 0xbf]);
        const file = Buffer.concat([byteOrderMark, Buffer.from(CSV)]);

        // Act
        await importUsersRequest(adminToken, { file });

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
        const response = await importUsersRequest(adminToken);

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
        const response = await importUsersRequest(adminToken, {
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
        const response = await importUsersRequest(adminToken, {
            fields: { note: "hello" },
            file: null,
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(importUsersFromCsv).not.toHaveBeenCalled();
    });

    it("should answer 415 when 'file' is a plain text field instead of an uploaded file", async () => {
        // Act
        const response = await importUsersRequest(adminToken, {
            textFile: CSV,
        });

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
            headers: { authorization: `Bearer ${adminToken}` },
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
                authorization: `Bearer ${adminToken}`,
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
                authorization: `Bearer ${adminToken}`,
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
        const response = await importUsersRequest(adminToken, { file });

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
        // Act
        const response = await importUsersRequest(flaggedAdminToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json()).toMatchObject({
            code: ErrorCode.PasswordChangeRequired,
        });
        expect(importUsersFromCsv).not.toHaveBeenCalled();
    });
});

describe("GET /api/users", () => {
    it("should answer 200 with all users when no role filter is provided", async () => {
        // Arrange
        const users = [
            {
                id: 1,
                lastname: "Doe",
                firstname: "Jane",
                email: "jane@example.com",
                role: Role.Student,
                isActive: true,
            },
            {
                id: 2,
                lastname: "Smith",
                firstname: "John",
                email: "john@example.com",
                role: Role.Admin,
                isActive: true,
            },
        ];

        vi.mocked(listUsers).mockResolvedValue(users);

        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/users",
            headers: {
                authorization: `Bearer ${adminToken}`,
            },
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(users);
        expect(listUsers).toHaveBeenCalledOnce();
        expect(listUsers).toHaveBeenCalledWith(expect.anything(), undefined, false);
    });

    it("should answer 200 with users filtered by role", async () => {
        // Arrange
        const users = [
            {
                id: 1,
                lastname: "Doe",
                firstname: "Jane",
                email: "jane@example.com",
                role: Role.Student,
                isActive: true,
            },
        ];

        vi.mocked(listUsers).mockResolvedValue(users);

        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/users?role=student",
            headers: {
                authorization: `Bearer ${adminToken}`,
            },
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(users);
        expect(listUsers).toHaveBeenCalledWith(expect.anything(), Role.Student, false);
    });

    it("should ask only the students in no class when withoutClass=true", async () => {
        // Arrange
        vi.mocked(listUsers).mockResolvedValue([]);

        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/users?role=student&withoutClass=true",
            headers: { authorization: `Bearer ${adminToken}` },
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(listUsers).toHaveBeenCalledWith(expect.anything(), Role.Student, true);
    });

    it("should answer 400 when withoutClass is not true or false", async () => {
        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/users?withoutClass=yes",
            headers: { authorization: `Bearer ${adminToken}` },
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(listUsers).not.toHaveBeenCalled();
    });

    it("should answer 400 when the role filter is invalid", async () => {
        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/users?role=unknown",
            headers: {
                authorization: `Bearer ${adminToken}`,
            },
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(listUsers).not.toHaveBeenCalled();
    });

    it("should answer 401 when no token is sent", async () => {
        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/users",
        });

        // Assert
        expect(response.statusCode).toBe(401);
        expect(listUsers).not.toHaveBeenCalled();
    });

    it("should answer 403 when the token belongs to a student", async () => {
        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/users",
            headers: {
                authorization: `Bearer ${studentToken}`,
            },
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(listUsers).not.toHaveBeenCalled();
    });

    it("should answer 403 PASSWORD_CHANGE_REQUIRED when the admin has not changed the password yet", async () => {
        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/users",
            headers: {
                authorization: `Bearer ${flaggedAdminToken}`,
            },
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json()).toMatchObject({
            code: ErrorCode.PasswordChangeRequired,
        });
        expect(listUsers).not.toHaveBeenCalled();
    });
});

describe("GET /api/me/profile", () => {
    it("should answer 200 with the student's own profile", async () => {
        // Arrange
        const profile = {
            id: 2,
            lastname: "Doe",
            firstname: "Jane",
            email: "jane@example.com",
            role: Role.Student,
        };

        vi.mocked(getMyProfile).mockResolvedValue(profile);

        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/me/profile",
            headers: {
                authorization: `Bearer ${studentToken}`,
            },
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(profile);
        expect(getMyProfile).toHaveBeenCalledOnce();
        expect(getMyProfile).toHaveBeenCalledWith(expect.anything(), 2);
    });

    it("should answer 200 with the admin's own profile", async () => {
        // Arrange
        const profile = {
            id: 1,
            lastname: "Smith",
            firstname: "John",
            email: "john@example.com",
            role: Role.Admin,
        };

        vi.mocked(getMyProfile).mockResolvedValue(profile);

        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/me/profile",
            headers: {
                authorization: `Bearer ${adminToken}`,
            },
        });

        // Assert
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(profile);
        expect(getMyProfile).toHaveBeenCalledWith(expect.anything(), 1);
    });

    it("should answer 401 when no token is sent", async () => {
        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/me/profile",
        });

        // Assert
        expect(response.statusCode).toBe(401);
        expect(getMyProfile).not.toHaveBeenCalled();
    });

    it("should answer 403 PASSWORD_CHANGE_REQUIRED when the user has not changed the password yet", async () => {
        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/me/profile",
            headers: {
                authorization: `Bearer ${flaggedAdminToken}`,
            },
        });

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json()).toMatchObject({
            code: ErrorCode.PasswordChangeRequired,
        });
        expect(getMyProfile).not.toHaveBeenCalled();
    });

    it("should answer 404 when the user does not exist", async () => {
        // Arrange
        vi.mocked(getMyProfile).mockRejectedValue(
            new RamError(ErrorCode.NotFound, "The user does not exist"),
        );

        // Act
        const response = await app.inject({
            method: "GET",
            url: "/api/me/profile",
            headers: {
                authorization: `Bearer ${studentToken}`,
            },
        });

        // Assert
        expect(response.statusCode).toBe(404);
        expect(getMyProfile).toHaveBeenCalledWith(expect.anything(), 2);
    });
});
