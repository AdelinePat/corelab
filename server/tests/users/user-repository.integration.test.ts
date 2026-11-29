import type {
    Pool,
    PoolConnection,
    ResultSetHeader,
    RowDataPacket,
} from "mysql2/promise";
import { type NewUserRecord, Role } from "../../src/users/user-types";
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    beforeEach,
    afterEach,
} from "vitest";
import { randomUUID } from "node:crypto";
import { createMysqlPool } from "../../src/databases/mysql-connection";
import { readMysqlConfig } from "../../src/databases/mysql-config";
import {
    createUser,
    createUsers,
    findAllUsersByIds,
    findUserById,
    findUserForLoginByEmail,
    findUserForLoginById,
    findUsers,
    updatePassword,
} from "../../src/users/user-repository";
import { ErrorCode } from "../../src/errors/error-code";
import { UserAlreadyExistsError } from "../../src/users/user-error";
import { loadSeedIds, withoutSeed } from "../helpers/seed";

let seedIds: Set<number>;

let pool: Pool;
let connection: PoolConnection;
const createdEmails: string[] = [];
const INEXISTANT_ID = 999_999_999;

beforeAll(() => {
    const result = readMysqlConfig(process.env);
    if (!result.ok) {
        throw new Error(
            `Cannot run integration tests: ${result.missing.join(", ")}`,
        );
    }
    pool = createMysqlPool(result.config);
});

afterAll(async () => {
    await pool.end(); // otherwise vitest hangs on open connections
});

beforeEach(async () => {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    seedIds = await loadSeedIds(connection, "users");
});

afterEach(async () => {
    await connection.rollback(); // undo everything the test did
    connection.release(); // give the connection back to the pool

    if (createdEmails.length > 0) {
        await pool.query("DELETE FROM users WHERE email IN (?)", [
            createdEmails,
        ]);
        createdEmails.length = 0;
    }
});

function buildRecord(): NewUserRecord {
    return {
        lastname: "Doe",
        firstname: "Jane",
        email: `test-${randomUUID()}@example.com`,
        role: Role.Student,
        passwordHash: "fake-hash",
    };
}

describe("createUser", () => {
    it("should insert the user when the record is valid", async () => {
        const record = buildRecord();

        const id = await createUser(connection, record);

        // read it back with the SAME connection, so the uncommitted row is visible
        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT lastname, firstname, email, `role`, password_hash FROM users WHERE id = ?",
            [id],
        );
        expect(rows).toEqual([
            {
                lastname: "Doe",
                firstname: "Jane",
                email: record.email,
                role: "student",
                password_hash: "fake-hash",
            },
        ]);
    });

    it("should reject the insert when the email already exists", async () => {
        const record = buildRecord();

        await createUser(connection, record);
        UserAlreadyExistsError;
        await expect(createUser(connection, record)).rejects.toBeInstanceOf(
            UserAlreadyExistsError,
        );
    });
});

describe("createUsers", () => {
    it("should insert all users and return their ids when the records are valid", async () => {
        const records = [buildRecord(), buildRecord()];
        createdEmails.push(...records.map((r) => r.email));

        const result = await createUsers(pool, records);

        const [rows] = await pool.query<RowDataPacket[]>(
            "SELECT id, email FROM users WHERE email IN (?) ORDER BY id",
            [records.map((r) => r.email)],
        );

        expect(rows).toEqual(result);
    });

    it("should save none of the users when one email already exists", async () => {
        const existing = buildRecord();
        const fresh = buildRecord();
        createdEmails.push(existing.email, fresh.email); // cleanup, even if the test fails

        await createUsers(pool, [existing]);

        await expect(
            createUsers(pool, [fresh, existing]),
        ).rejects.toMatchObject({
            code: ErrorCode.Conflict,
            details: { email: existing.email },
        });

        const [rows] = await pool.query<RowDataPacket[]>(
            "SELECT email FROM users WHERE email = ?",
            [fresh.email],
        );
        expect(rows).toHaveLength(0);
    });
});

describe("findUserForLoginByEmail", () => {
    it("should return the user with its hash when the email exists", async () => {
        // Arrange
        const record = buildRecord();
        const id = await createUser(connection, record);

        // Act
        const user = await findUserForLoginByEmail(connection, record.email);

        // Assert
        expect(user).not.toBeNull();
        expect(user).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            passwordHash: record.passwordHash,
            passwordChangedAt: null,
        });
    });

    it("should return null when the email is unknown", async () => {
        // Arrange
        const record = buildRecord();

        // Act
        const user = await findUserForLoginByEmail(pool, record.email);

        // Assert
        expect(user).toBeNull();
    });
});

describe("findUserById", () => {
    it("should return the user without its hash when the id exists", async () => {
        // Arrange
        const record = buildRecord();
        const id = await createUser(connection, record);

        // Act
        const user = await findUserById(connection, id);

        // Assert
        expect(user).not.toBeNull();
        expect(user).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            passwordChangedAt: null,
        });
    });

    it("should return null when the id is unknown", async () => {
        // Act
        const user = await findUserById(pool, INEXISTANT_ID);

        // Assert
        expect(user).toBeNull();
    });
});

describe("findUserForLoginById", () => {
    it("should return the user with its hash when the id exists", async () => {
        // Arrange
        const record = buildRecord();
        const id = await createUser(connection, record);

        // Act
        const user = await findUserForLoginById(connection, id);

        // Assert
        expect(user).not.toBeNull();
        expect(user).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            passwordHash: record.passwordHash,
            passwordChangedAt: null,
        });
    });

    it("should return null when the id is unknown", async () => {
        // Act
        const user = await findUserForLoginById(pool, INEXISTANT_ID);

        // Assert
        expect(user).toBeNull();
    });
});

describe("updatePassword", () => {
    it("should return the user with its hash when the id exists", async () => {
        // Arrange
        const newPassword = "new-password";
        const record = buildRecord();
        const id = await createUser(connection, record);

        // Act
        const updated = await updatePassword(connection, id, newPassword); // delibarately not hashed for assertion
        const user = await findUserForLoginById(connection, id);

        // Assert
        expect(updated).toBe(true);
        expect(user).not.toBeNull();
        expect(user).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            passwordHash: "new-password",
            passwordChangedAt: expect.any(Date),
        });
    });
});

describe("findAllUsersByIds", () => {
    it("should return existing and active users with their role and isActive flag", async () => {
        // Arrange
        const record = buildRecord();
        const record2 = buildRecord();
        const id = await createUser(connection, record);
        const id2 = await createUser(connection, record2);

        // Act
        const [user1, user2] = await findAllUsersByIds(
            connection,
            new Set([id, id2]),
        );

        // Assert
        expect(user1).not.toBeNull();
        expect(user2).not.toBeNull();
        expect(user1).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            isActive: true,
        });
        expect(user2).toEqual({
            id: id2,
            lastname: record2.lastname,
            firstname: record2.firstname,
            email: record2.email,
            role: record2.role,
            isActive: true,
        });
    });

    it("should return existing and archived users with their role and isActive flag", async () => {
        // Arrange
        const record = buildRecord();
        const record2 = buildRecord();
        const id = await createUser(connection, record);
        const id2 = await createUser(connection, record2);
        await connection.execute<ResultSetHeader>(
            "UPDATE users SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL",
            [id],
        );
        await connection.execute<ResultSetHeader>(
            "UPDATE users SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL",
            [id2],
        );

        // Act
        const [user1, user2] = await findAllUsersByIds(
            connection,
            new Set([id, id2]),
        );

        // Assert
        expect(user1).not.toBeNull();
        expect(user2).not.toBeNull();
        expect(user1).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            isActive: false,
        });
        expect(user2).toEqual({
            id: id2,
            lastname: record2.lastname,
            firstname: record2.firstname,
            email: record2.email,
            role: record2.role,
            isActive: false,
        });
    });

    it("should omit ids that do not exist", async () => {
        // Arrange
        const record = buildRecord();
        const id = await createUser(connection, record);

        // Act
        const result = await findAllUsersByIds(
            connection,
            new Set([id, INEXISTANT_ID]),
        );

        // Assert
        expect(result.length).toBe(1);
        expect(result[0]).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            isActive: true,
        });
    });

    it("should return an empty array when no valid IDs are provided", async () => {
        // Act
        const result = await findAllUsersByIds(connection, new Set());

        // Assert
        expect(result.length).toBe(0);
    });
});

describe("findUsers", () => {
    it("should return all users with their role and isActive flag when no role is provided", async () => {
        // Arrange
        const student = buildRecord();
        const admin = {
            ...buildRecord(),
            role: Role.Admin,
        };

        const studentId = await createUser(connection, student);
        const adminId = await createUser(connection, admin);

        // Act
        const users = withoutSeed(await findUsers(connection), seedIds);

        // Assert
        expect(users).toEqual([
            {
                id: studentId,
                lastname: student.lastname,
                firstname: student.firstname,
                email: student.email,
                role: Role.Student,
                isActive: true,
            },
            {
                id: adminId,
                lastname: admin.lastname,
                firstname: admin.firstname,
                email: admin.email,
                role: Role.Admin,
                isActive: true,
            },
        ]);
    });

    it("should return only students when the role is Student", async () => {
        // Arrange
        const student = buildRecord();
        const admin = {
            ...buildRecord(),
            role: Role.Admin,
        };

        const studentId = await createUser(connection, student);
        await createUser(connection, admin);

        // Act
        const users = withoutSeed(
            await findUsers(connection, Role.Student),
            seedIds,
        );

        // Assert
        expect(users).toEqual([
            {
                id: studentId,
                lastname: student.lastname,
                firstname: student.firstname,
                email: student.email,
                role: Role.Student,
                isActive: true,
            },
        ]);
    });

    it("should return only admins when the role is Admin", async () => {
        // Arrange
        const student = buildRecord();
        const admin = {
            ...buildRecord(),
            role: Role.Admin,
        };

        await createUser(connection, student);
        const adminId = await createUser(connection, admin);

        // Act
        const users = withoutSeed(
            await findUsers(connection, Role.Admin),
            seedIds,
        );

        // Assert
        expect(users).toEqual([
            {
                id: adminId,
                lastname: admin.lastname,
                firstname: admin.firstname,
                email: admin.email,
                role: Role.Admin,
                isActive: true,
            },
        ]);
    });

    it("should include archived users with isActive set to false", async () => {
        // Arrange
        const student = buildRecord();
        const studentId = await createUser(connection, student);

        await connection.execute<ResultSetHeader>(
            "UPDATE users SET deleted_at = NOW() WHERE id = ?",
            [studentId],
        );

        // Act
        const users = withoutSeed(await findUsers(connection), seedIds);

        // Assert
        expect(users).toEqual([
            {
                id: studentId,
                lastname: student.lastname,
                firstname: student.firstname,
                email: student.email,
                role: Role.Student,
                isActive: false,
            },
        ]);
    });

    it("should return an empty array when no users match the role", async () => {
        // Arrange
        const student = buildRecord();
        await createUser(connection, student);

        // Act
        const users = withoutSeed(
            await findUsers(connection, Role.Admin),
            seedIds,
        );

        // Assert
        expect(users).toEqual([]);
    });
});
