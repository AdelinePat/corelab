import type { Pool, PoolConnection } from "mysql2/promise";
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import { randomUUID } from "node:crypto";
import { createMysqlPool } from "../../src/databases/mysql-connection";
import { readMysqlConfig } from "../../src/databases/mysql-config";
import { createUser, findUsersWithoutClass } from "../../src/users/user-repository";
import { saveNewClass } from "../../src/classes/class-repository";
import { addMembersToClass } from "../../src/classes/class-member-repository";
import { Role } from "../../src/users/user-types";
import { buildNewClass } from "../helpers/class-fixtures";
import { loadSeedIds, withoutSeed } from "../helpers/seed";

let pool: Pool;
let connection: PoolConnection;
let seedIds: Set<number>;

beforeAll(() => {
    const result = readMysqlConfig(process.env);
    if (!result.ok) {
        throw new Error(`Cannot run integration tests: ${result.missing.join(", ")}`);
    }
    pool = createMysqlPool(result.config);
});

afterAll(async () => {
    await pool.end();
});

beforeEach(async () => {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    seedIds = await loadSeedIds(connection, "users"); // the seed users may be in a class or not
});

afterEach(async () => {
    await connection.rollback(); // undo everything the test did
    connection.release();
});

async function createAccount(role: Role): Promise<number> {
    return createUser(connection, {
        lastname: "Doe",
        firstname: "Jane",
        email: `test-${randomUUID()}@example.com`,
        role,
        passwordHash: "fake-hash",
    });
}

async function ids(role?: Role): Promise<number[]> {
    return withoutSeed(await findUsersWithoutClass(connection, role), seedIds).map((user) => user.id);
}

describe("findUsersWithoutClass", () => {
    it("should leave out the students that are already in a class", async () => {
        // Arrange
        const free = await createAccount(Role.Student);
        const taken = await createAccount(Role.Student);
        const classId = await saveNewClass(connection, buildNewClass());
        await addMembersToClass(connection, classId, new Set([taken]));

        // Act
        const result = await ids(Role.Student);

        // Assert
        expect(result).toContain(free);
        expect(result).not.toContain(taken);
    });

    it("should leave out the archived users", async () => {
        // Arrange
        const archived = await createAccount(Role.Student);
        await connection.execute("UPDATE users SET deleted_at = NOW() WHERE id = ?", [archived]);

        // Act & Assert
        expect(await ids(Role.Student)).not.toContain(archived);
    });

    it("should keep only the asked role", async () => {
        // Arrange
        const student = await createAccount(Role.Student);
        const admin = await createAccount(Role.Admin);

        // Act
        const students = await ids(Role.Student);

        // Assert
        expect(students).toContain(student);
        expect(students).not.toContain(admin);
        expect(await ids()).toEqual(expect.arrayContaining([student, admin]));
    });
});
