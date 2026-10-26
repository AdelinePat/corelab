import { describe, it, expect, beforeEach } from 'vitest';
import { importUsersFromCsv } from './user-service';
import type { Pool } from 'mysql2/promise';
import { ErrorCode } from '../errors/error-code';
import { vi } from 'vitest';
import { createUsers } from './user-repository';
import argon2 from 'argon2';
import { Role } from './user-types';
import RamError from '../errors/ram-error';

vi.mock('./user-repository', () => ({
    createUsers: vi.fn(),
}));

describe('importUsersFromCsv', () => {
    const VALID_CSV =
        'lastname;firstname;email\n' +
        'Smith;Alice;alice@example.com\n' +
        'Martin;Bob;bob@example.com';
    const VALID_CREATED_USERS = [
        { id: 1, email: 'alice@example.com' },
        { id: 2, email: 'bob@example.com' },
    ];

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('should throw ValidationFailed with the row errors when the CSV is invalid', async () => {
        // Arrange
        const csv = 'lastname;firstname;email\nSmith;Alice;not-an-email';
        const fakePool = {} as Pool; // never reached: the service stops before the DB

        // Act & Assert
        await expect(importUsersFromCsv(fakePool, csv)).rejects.toMatchObject({
            code: ErrorCode.ValidationFailed,
            details: expect.any(Array),
        });
    });

    it('should return importedCount and createdUsers when the CSV is valid', async () => {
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

    it('should hash the password when building the records', async () => {
        // Arrange
        vi.mocked(createUsers).mockResolvedValue([]);

        // Act
        await importUsersFromCsv({} as Pool, VALID_CSV);
        const records = vi.mocked(createUsers).mock.calls[0][1];

        // Assert
        expect(records).toHaveLength(2);
        for (const record of records) {
            expect(record.passwordHash).not.toBe('TEMP_PASSWORD');
            expect(
                await argon2.verify(record.passwordHash, 'TEMP_PASSWORD'),
            ).toBe(true);
        }
    });

    it('should pass the parsed fields and the role to createUsers', async () => {
        // Arrange
        vi.mocked(createUsers).mockResolvedValue([]);

        // Act
        await importUsersFromCsv({} as Pool, VALID_CSV);
        const records = vi.mocked(createUsers).mock.calls[0][1];

        // Assert
        expect(records).toMatchObject([
            {
                lastname: 'Smith',
                firstname: 'Alice',
                email: 'alice@example.com',
                role: Role.Student,
            },
            {
                lastname: 'Martin',
                firstname: 'Bob',
                email: 'bob@example.com',
                role: Role.Student,
            },
        ]);
    });

    it('should rethrow the error when createUsers fails with Conflict', async () => {
        // Arrange
        const conflict = new RamError(ErrorCode.Conflict, 'duplicate', {
            details: { email: 'alice@example.com' },
        });
        vi.mocked(createUsers).mockRejectedValue(conflict);

        // Act & Assert
        await expect(importUsersFromCsv({} as Pool, VALID_CSV)).rejects.toBe(
            conflict,
        );
    });
});
