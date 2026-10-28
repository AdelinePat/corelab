import type { Pool } from 'mysql2/promise';
import { parseCsv } from '../csv/csv-parser';
import { parseUsers } from './importer/user-importer';
import { ErrorCode } from '../errors/error-code';
import RamError from '../errors/ram-error';
import { type NewUser, type NewUserRecord, Role } from './user-types';
import argon2 from 'argon2';
import { createUsers } from './user-repository';

export async function importUsersFromCsv(pool: Pool, text: string) {
    const rows = parseCsv(text);
    const result = parseUsers(rows);
    if (!result.ok) {
        throw new RamError(
            ErrorCode.ValidationFailed,
            'The CSV file is invalid',
            { details: result.errors },
        );
    }
    return importUsers(pool, result.items);
}

async function importUsers(pool: Pool, users: NewUser[]) {
    const records: NewUserRecord[] = [];

    for (const user of users) {
        const dateOfBirth = user.dateOfBirth?.toISOString().slice(0, 10);
        const partialPassword = `${user.firstname.slice(0, 1).toLowerCase()}${user.lastname.toLowerCase()}`;
        const tempPassword = dateOfBirth
            ? `${partialPassword}-${dateOfBirth}`
            : partialPassword;

        records.push({
            ...user,
            role: user.role ?? Role.Student,
            passwordHash: await argon2.hash(tempPassword), // TODO: generate a real password hash
        });
    }
    const createdUsers = await createUsers(pool, records);
    return { importedCount: createdUsers.length, createdUsers: createdUsers };
}
