import type { Pool, PoolConnection } from "mysql2/promise";
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import { randomUUID } from "node:crypto";
import { createMysqlPool } from "../../src/databases/mysql-connection";
import { readMysqlConfig } from "../../src/databases/mysql-config";
import {
    consumePasswordToken,
    findPasswordToken,
    insertPasswordToken,
    invalidatePasswordTokensOfUser,
} from "../../src/auth/password-token-repository";
import { PasswordTokenPurpose } from "../../src/auth/password-token-types";
import { createUser } from "../../src/users/user-repository";
import { Role } from "../../src/users/user-types";
import { generateRawToken, hashToken } from "../../src/auth/token-hash";

let pool: Pool;
let connection: PoolConnection;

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
});

afterEach(async () => {
    await connection.rollback(); // undo everything the test did
    connection.release();
});

const HOUR = 60 * 60 * 1000;

async function createStudent(): Promise<number> {
    return createUser(connection, {
        lastname: "Lovelace",
        firstname: "Ada",
        email: `test-${randomUUID()}@example.com`,
        role: Role.Student,
        passwordHash: "fake-hash",
    });
}

async function storeToken(userId: number, expiresInMs = HOUR): Promise<string> {
    const tokenHash = hashToken(generateRawToken());
    await insertPasswordToken(connection, {
        userId,
        tokenHash,
        purpose: PasswordTokenPurpose.Invite,
        expiresAt: new Date(Date.now() + expiresInMs),
    });
    return tokenHash;
}

describe("insertPasswordToken / findPasswordToken", () => {
    it("should find the stored token by its hash, unused", async () => {
        // Arrange
        const userId = await createStudent();
        const tokenHash = await storeToken(userId);

        // Act
        const token = await findPasswordToken(connection, tokenHash);

        // Assert
        expect(token).toMatchObject({ userId, tokenHash, purpose: PasswordTokenPurpose.Invite, usedAt: null });
        expect(token?.expiresAt).toBeInstanceOf(Date);
    });

    it("should return null for an unknown hash", async () => {
        expect(await findPasswordToken(connection, hashToken("unknown"))).toBeNull();
    });
});

describe("consumePasswordToken", () => {
    it("should use the token once, then refuse it", async () => {
        // Arrange
        const userId = await createStudent();
        const tokenHash = await storeToken(userId);

        // Act
        const first = await consumePasswordToken(connection, tokenHash, new Date());
        const second = await consumePasswordToken(connection, tokenHash, new Date());

        // Assert
        expect(first).toBe(true);
        expect(second).toBe(false);
        expect((await findPasswordToken(connection, tokenHash))?.usedAt).toBeInstanceOf(Date);
    });

    it("should refuse an expired token: the date is checked by the SQL itself", async () => {
        // Arrange
        const userId = await createStudent();
        const tokenHash = await storeToken(userId, -1000); // expired one second ago

        // Act & Assert
        expect(await consumePasswordToken(connection, tokenHash, new Date())).toBe(false);
        expect((await findPasswordToken(connection, tokenHash))?.usedAt).toBeNull();
    });

    it("should refuse an unknown token", async () => {
        expect(await consumePasswordToken(connection, hashToken("unknown"), new Date())).toBe(false);
    });
});

describe("invalidatePasswordTokensOfUser", () => {
    it("should stop every unused token of the user, and only theirs", async () => {
        // Arrange
        const userId = await createStudent();
        const otherId = await createStudent();
        const first = await storeToken(userId);
        const second = await storeToken(userId);
        const other = await storeToken(otherId);

        // Act
        const count = await invalidatePasswordTokensOfUser(connection, userId, new Date());

        // Assert
        expect(count).toBe(2);
        expect(await consumePasswordToken(connection, first, new Date())).toBe(false);
        expect(await consumePasswordToken(connection, second, new Date())).toBe(false);
        expect(await consumePasswordToken(connection, other, new Date())).toBe(true);
    });
});
