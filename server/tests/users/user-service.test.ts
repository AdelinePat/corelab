import { describe, it, expect, beforeEach } from "vitest";
import { importUsersFromCsv } from "../../src/users/user-service";
import type { Pool } from "mysql2/promise";
import { ErrorCode } from "../../src/errors/error-code";
import { vi } from "vitest";
import { createUsers } from "../../src/users/user-repository";
import argon2 from "argon2";
import { Role } from "../../src/users/user-types";
import RamError from "../../src/errors/ram-error";

vi.mock("../../src/users/user-repository", () => ({
    createUsers: vi.fn(),
}));

describe("importUsersFromCsv", () => {
    const mandatoryHeader = "lastname;firstname;email;dateOfBirth";
    const dateOfBirth = new Date("2000-01-01T00:00:00Z");
    const VALID_CSV =
        mandatoryHeader +
        "\n" +
        "Smith;Alice;alice@example.com;2000-01-01\n" +
        "Martin;Bob;bob@example.com;2000-01-01";
    const VALID_CREATED_USERS = [
        { id: 1, email: "alice@example.com" },
        { id: 2, email: "bob@example.com" },
    ];

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should throw ValidationFailed with the row errors when the CSV is invalid", async () => {
        // Arrange
        const csv = `${mandatoryHeader}\nSmith;Alice;not-an-email;2000-01-01`;
        const fakePool = {} as Pool; // never reached: the service stops before the DB

        // Act & Assert
        await expect(importUsersFromCsv(fakePool, csv)).rejects.toMatchObject({
            code: ErrorCode.ValidationFailed,
            details: expect.any(Array),
        });
    });

    it("should return importedCount and createdUsers when the CSV is valid", async () => {
        // Arrange
        vi.mocked(createUsers).mockResolvedValue(VALID_CREATED_USERS);

        // Act
        const result = await importUsersFromCsv({} as Pool, VALID_CSV);

        // Assert
        expect(result).toEqual({
            importedCount: 2,
            createdUsers: VALID_CREATED_USERS,
        });
    });

    it("should hash the password when building the records", async () => {
        // Arrange
        vi.mocked(createUsers).mockResolvedValue([]);

        // Act
        await importUsersFromCsv({} as Pool, VALID_CSV);
        const records = vi.mocked(createUsers).mock.calls[0][1];

        // Assert
        expect(records).toHaveLength(2);
        for (const record of records) {
            const tempPassword = `${record.firstname.slice(0, 1).toLowerCase()}${record.lastname.toLowerCase()}-2000-01-01`;

            expect(record.passwordHash).not.toBe(tempPassword);
            expect(await argon2.verify(record.passwordHash, tempPassword)).toBe(
                true,
            );
        }
    });

    it("should pass the parsed fields and the role to createUsers", async () => {
        // Arrange
        vi.mocked(createUsers).mockResolvedValue([]);

        // Act
        await importUsersFromCsv({} as Pool, VALID_CSV);
        const records = vi.mocked(createUsers).mock.calls[0][1];

        // Assert
        expect(records).toMatchObject([
            {
                lastname: "Smith",
                firstname: "Alice",
                email: "alice@example.com",
                dateOfBirth,
                role: Role.Student,
            },
            {
                lastname: "Martin",
                firstname: "Bob",
                email: "bob@example.com",
                dateOfBirth,
                role: Role.Student,
            },
        ]);
    });

    it("should rethrow the error when createUsers fails with Conflict", async () => {
        // Arrange
        const conflict = new RamError(ErrorCode.Conflict, "duplicate", {
            details: { email: "alice@example.com" },
        });
        vi.mocked(createUsers).mockRejectedValue(conflict);

        // Act & Assert
        await expect(importUsersFromCsv({} as Pool, VALID_CSV)).rejects.toBe(
            conflict,
        );
    });
});
