import { describe, it, expect, beforeEach } from "vitest";
import {
    importUsersFromCsv,
    listUsers,
    getMyProfile,
} from "../../src/users/user-service";
import type { Pool } from "mysql2/promise";
import { ErrorCode } from "../../src/errors/error-code";
import { vi } from "vitest";
import {
    createUsers,
    findUserById,
    findUsers,
} from "../../src/users/user-repository";
import argon2 from "argon2";
import { Role } from "../../src/users/user-types";
import RamError from "../../src/errors/ram-error";
import { UsersDoesNotExistError } from "../../src/users/user-error";

vi.mock("../../src/users/user-repository", () => ({
    createUsers: vi.fn(),
    findUserById: vi.fn(),
    findUsers: vi.fn(),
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
            const tempPassword = `${record.firstname.slice(0, 1).toUpperCase()}${record.lastname.toLowerCase()}-2000-01-01`;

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

describe("listUsers", () => {
    const fakePool = {} as Pool;

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should return all users when no role is provided", async () => {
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

        vi.mocked(findUsers).mockResolvedValue(users);

        // Act
        const result = await listUsers(fakePool);

        // Assert
        expect(findUsers).toHaveBeenCalledOnce();
        expect(findUsers).toHaveBeenCalledWith(fakePool);
        expect(result).toEqual(users);
    });

    it("should return users filtered by role when a role is provided", async () => {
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

        vi.mocked(findUsers).mockResolvedValue(users);

        // Act
        const result = await listUsers(fakePool, Role.Student);

        // Assert
        expect(findUsers).toHaveBeenCalledOnce();
        expect(findUsers).toHaveBeenCalledWith(fakePool, Role.Student);
        expect(result).toEqual(users);
    });
});

describe("getMyProfile", () => {
    const fakePool = {} as Pool;

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should return the user's public profile when the user exists", async () => {
        // Arrange
        const user = {
            id: 1,
            lastname: "Doe",
            firstname: "Jane",
            email: "jane@example.com",
            role: Role.Student,
            passwordChangedAt: new Date(),
        };

        vi.mocked(findUserById).mockResolvedValue(user);

        // Act
        const result = await getMyProfile(fakePool, user.id);

        // Assert
        expect(findUserById).toHaveBeenCalledOnce();
        expect(findUserById).toHaveBeenCalledWith(fakePool, user.id);

        expect(result).toEqual({
            id: user.id,
            lastname: user.lastname,
            firstname: user.firstname,
            email: user.email,
            role: user.role,
        });

        // Sensitive/internal fields must not be returned.
        expect(result).not.toHaveProperty("passwordChangedAt");
        expect(result).not.toHaveProperty("passwordHash");
    });

    it("should throw UsersDoesNotExistError when the user does not exist", async () => {
        // Arrange
        const userId = 999_999_999;

        vi.mocked(findUserById).mockResolvedValue(null);

        // Act & Assert
        await expect(getMyProfile(fakePool, userId)).rejects.toBeInstanceOf(
            UsersDoesNotExistError,
        );

        expect(findUserById).toHaveBeenCalledWith(fakePool, userId);
    });
});
