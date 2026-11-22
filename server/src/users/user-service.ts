import type { Pool } from "mysql2/promise";
import { parseCsv } from "../csv/csv-parser";
import { parseUsers } from "./importer/user-importer";
import { ErrorCode } from "../errors/error-code";
import RamError from "../errors/ram-error";
import { Role } from "./user-types";
import type {
    NewUser,
    NewUserRecord,
    User,
    UserWithActiveFlag,
} from "./user-types";
import argon2 from "argon2";
import { createUsers, findUsers, findUserById } from "./user-repository";
import { UsersDoesNotExistError } from "./user-error";

export async function importUsersFromCsv(pool: Pool, text: string) {
    const rows = parseCsv(text);
    const result = parseUsers(rows);
    if (!result.ok) {
        throw new RamError(
            ErrorCode.ValidationFailed,
            "The CSV file is invalid",
            { details: result.errors },
        );
    }
    return importUsers(pool, result.items);
}

async function importUsers(pool: Pool, users: NewUser[]) {
    const records: NewUserRecord[] = [];

    for (const user of users) {
        const dateOfBirth = user.dateOfBirth?.toISOString().slice(0, 10);
        const partialPassword = `${user.firstname.slice(0, 1).toUpperCase()}${user.lastname.toLowerCase()}`;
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

export async function listUsers(
    pool: Pool,
    role?: Role,
): Promise<UserWithActiveFlag[]> {
    if (role === undefined) {
        return findUsers(pool);
    }
    return findUsers(pool, role);
}

export async function getMyProfile(pool: Pool, userId: number): Promise<User> {
    const user = await findUserById(pool, userId);

    if (!user) {
        throw new UsersDoesNotExistError(new Set([userId]));
    }

    return {
        id: user.id,
        firstname: user.firstname,
        lastname: user.lastname,
        email: user.email,
        role: user.role,
    };
}
