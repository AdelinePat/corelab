import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type {
    NewUserRecord,
    UserForLogin,
    UserWithActiveFlag,
    UserWithPasswordDate,
} from "./user-types";
import { type Queryable } from "../databases/mysql-connection";
import { UserAlreadyExistsError } from "./user-error";
import { isDuplicateEntry } from "../databases/mysql-error-helper";
import { toUserForLogin, toUserWithActiveFlag, toUserWithPasswordDate } from "./user-mapper";
import { Role } from "./user-types";

export async function createUser(
    db: Queryable,
    record: NewUserRecord,
): Promise<number> {
    const sql =
        "INSERT INTO users (lastname, firstname, email, `role`, password_hash) VALUES (?, ?, ?, ?, ?)";
    const values = [
        record.lastname,
        record.firstname,
        record.email,
        record.role,
        record.passwordHash,
    ];

    try {
        const [result] = await db.execute<ResultSetHeader>(sql, values);
        return result.insertId;
    } catch (err) {
        if (isDuplicateEntry(err)) {
            throw new UserAlreadyExistsError(record.email, {
                cause: err,
                details: { email: record.email },
            });
        }
        throw err;
    }
}

export async function createUsers(
    pool: Pool,
    records: NewUserRecord[],
): Promise<{ id: number; email: string }[]> {
    const conn = await pool.getConnection();
    const created: { id: number; email: string }[] = [];

    try {
        await conn.beginTransaction();
        for (const user of records) {
            const id = await createUser(conn, user);
            created.push({ id, email: user.email });
        }
        await conn.commit();
        return created;
    } catch (err) {
        try {
            await conn.rollback();
        } catch (rollbackErr) {
            // Log rollback error, but don't mask the original error
            console.error("Rollback failed:", rollbackErr);
        }
        throw err;
    } finally {
        conn.release();
    }
}

export async function findUserForLoginByEmail(
    db: Queryable,
    email: string,
): Promise<UserForLogin | null> {
    const sql =
        "SELECT id, firstname, lastname, email, `role`, password_hash, " +
        "password_changed_at FROM users " +
        "WHERE email = ? AND deleted_at IS NULL";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [email]);

    return rows.length > 0 ? toUserForLogin(rows[0]) : null;
}

export async function findUserForLoginById(
    db: Queryable,
    userId: number,
): Promise<UserForLogin | null> {
    const sql =
        "SELECT id, firstname, lastname, email, `role`, password_hash, " +
        "password_changed_at FROM users " +
        "WHERE id = ? AND deleted_at IS NULL";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [userId]);

    return rows.length > 0 ? toUserForLogin(rows[0]) : null;
}

export async function findUserById(
    db: Queryable,
    userId: number,
): Promise<UserWithPasswordDate | null> {
    const sql =
        "SELECT id, firstname, lastname, email, `role`, " +
        "password_changed_at FROM users " +
        "WHERE id = ? AND deleted_at IS NULL";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [userId]);

    return rows.length > 0 ? toUserWithPasswordDate(rows[0]) : null;
}

// user.repository.ts
export async function updatePassword(
    db: Queryable,
    userId: number,
    passwordHash: string,
): Promise<boolean> {
    const sql =
        "UPDATE users SET password_hash = ?, password_changed_at = NOW() " +
        "WHERE id = ? AND deleted_at IS NULL";
    const [result] = await db.execute<ResultSetHeader>(sql, [
        passwordHash,
        userId,
    ]);

    return result.affectedRows > 0;
}

export async function findAllUsersByIds(
    db: Queryable,
    userIds: Set<number>,
): Promise<UserWithActiveFlag[]> {
    if (userIds.size === 0) return [];

    const placeHolders = Array.from(userIds)
        .map(() => "?")
        .join(", ");
    const sql = `SELECT id, firstname, lastname, email, \`role\`, deleted_at
             FROM users
             WHERE id IN (${placeHolders})
             ORDER BY id`;

    const [rows] = await db.execute<RowDataPacket[]>(sql, Array.from(userIds));

    return rows.map(toUserWithActiveFlag);
}

export async function findUsers(
    db: Queryable,
    role?: Role,
): Promise<UserWithActiveFlag[]> {
    const whereRole = role ? "WHERE `role` = ?" : "";
    const sql = `
        SELECT id, firstname, lastname, email, \`role\`, deleted_at
        FROM users
        ${whereRole}
        ORDER BY id
    `;

    const values = role ? [role] : [];
    const [rows] = await db.execute<RowDataPacket[]>(sql, values);

    return rows.map(toUserWithActiveFlag);
}
// the active users that are in no class yet: the ones that can still join one
// (a student is in one class at most: uq_class_members_user)
export async function findUsersWithoutClass(
    db: Queryable,
    role?: Role,
): Promise<UserWithActiveFlag[]> {
    const andRole = role ? "AND u.`role` = ?" : "";
    const sql = `
        SELECT u.id, u.firstname, u.lastname, u.email, u.\`role\`, u.deleted_at
        FROM users u
        WHERE u.deleted_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM class_members cm WHERE cm.user_id = u.id)
            ${andRole}
        ORDER BY u.id
    `;

    const values = role ? [role] : [];
    const [rows] = await db.execute<RowDataPacket[]>(sql, values);

    return rows.map(toUserWithActiveFlag);
}
