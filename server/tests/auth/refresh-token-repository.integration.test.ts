import type { Pool, PoolConnection } from "mysql2/promise";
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
    insertRefreshToken,
    findRefreshToken,
    deleteRefreshToken,
    deleteRefreshTokenByUserId,
} from "../../src/auth/refresh-token-repository";
import { createUser } from "../../src/users/user-repository";
import { Role } from "../../src/users/user-types";
import type { NewRefreshToken } from "../../src/auth/auth-types";

describe("refresh-token-repository", () => {
    let pool: Pool;
    let connection: PoolConnection;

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
    });

    afterEach(async () => {
        await connection.rollback(); // undo everything the test did
        connection.release(); // give the connection back to the pool
    });

    async function buildNewRefreshToken(): Promise<NewRefreshToken> {
        const userId = await createUser(connection, {
            lastname: "Doe",
            firstname: "Jane",
            email: `test-${randomUUID()}@example.com`,
            role: Role.Student,
            passwordHash: "fake-hash",
        });
        return {
            userId,
            tokenHash: randomUUID().replaceAll("-", "").repeat(2),
            expiresAt: new Date("2030-01-01T00:00:00Z"),
        };
    }

    it("should return the stored token when the hash exists", async () => {
        // Arrange
        const validRefreshToken = await buildNewRefreshToken();
        const newRefreshTokenId = await insertRefreshToken(
            connection,
            validRefreshToken,
        );

        // Act
        const token = await findRefreshToken(
            connection,
            validRefreshToken.tokenHash,
        );

        // Assert
        expect(token).not.toBeNull();
        expect(token).toEqual({
            ...validRefreshToken,
            createdAt: expect.any(Date),
        });
    });

    it("should return null when the hash is unknown", async () => {
        // Act
        const token = await findRefreshToken(connection, "unknown-token");

        // Assert
        expect(token).toBeNull();
    });

    it("should delete the token and return true when the hash exists", async () => {
        // Arrange
        const validRefreshToken = await buildNewRefreshToken();
        const newRefreshTokenId = await insertRefreshToken(
            connection,
            validRefreshToken,
        );

        // Act
        const token = await deleteRefreshToken(
            connection,
            validRefreshToken.tokenHash,
        );

        // Assert
        expect(token).toBe(true);
        expect(
            await findRefreshToken(connection, validRefreshToken.tokenHash),
        ).toBeNull();
    });

    it("should delete the token and return true when the userId exists", async () => {
        // Arrange
        const validRefreshToken = await buildNewRefreshToken();
        const newRefreshTokenId = await insertRefreshToken(
            connection,
            validRefreshToken,
        );

        // Act
        const token = await deleteRefreshTokenByUserId(
            connection,
            validRefreshToken.userId,
        );

        // Assert
        expect(token).toBe(true);
        expect(
            await findRefreshToken(connection, validRefreshToken.tokenHash),
        ).toBeNull();
    });
});
