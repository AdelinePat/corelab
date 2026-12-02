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
import type { MailContext } from "../mail/mailer";
import { sendPasswordLink } from "../auth/password-link-service";
import { InviteStatus, PasswordTokenPurpose } from "../auth/password-token-types";
import { generateRawToken } from "../auth/token-hash";
import { createUsers, findUsers, findUserById, findUsersWithoutClass } from "./user-repository";
import { UsersDoesNotExistError } from "./user-error";

export type ImportedUser = { id: number; email: string };
export type Invite = { userId: number; email: string; status: InviteStatus };
export type ImportResult = { importedCount: number; createdUsers: ImportedUser[]; invites: Invite[] };

export async function importUsersFromCsv(
    pool: Pool,
    text: string,
    mail: MailContext,
): Promise<ImportResult> {
    const rows = parseCsv(text);
    const result = parseUsers(rows);
    if (!result.ok) {
        throw new RamError(
            ErrorCode.ValidationFailed,
            "The CSV file is invalid",
            { details: result.errors },
        );
    }
    return importUsers(pool, result.items, mail);
}

async function importUsers(pool: Pool, users: NewUser[], mail: MailContext): Promise<ImportResult> {
    const records: NewUserRecord[] = [];

    for (const user of users) {
        records.push({
            ...user,
            role: user.role ?? Role.Student,
            // a random secret nobody knows: the account cannot be used before the user
            // chooses a password with the link of the email
            passwordHash: await argon2.hash(generateRawToken()),
        });
    }
    const createdUsers = await createUsers(pool, records);

    // AFTER the commit: an email is never sent for a user that was rolled back.
    // A mail problem does not fail the import: the admin sees "failed" and can send a new link.
    const invites: Invite[] = [];
    for (const user of createdUsers) {
        const status = await sendPasswordLink(pool, mail, user.id, PasswordTokenPurpose.Invite);
        invites.push({ userId: user.id, email: user.email, status });
    }

    return { importedCount: createdUsers.length, createdUsers, invites };
}

// withoutClass: only the active users that are in no class (the ones a class can still take)
export async function listUsers(
    pool: Pool,
    role?: Role,
    withoutClass = false,
): Promise<UserWithActiveFlag[]> {
    if (role === undefined) {
        return findUsers(pool);
    }
    if (role === Role.Student && withoutClass) {
        return findUsersWithoutClass(pool, role);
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
