import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type { NewUserRecord, Role, User } from "./user-types";

type Queryable = Pick<Pool, "execute">;   // anything that can run a statement

function toUser(row: RowDataPacket): User {
    return {
        id: row.id,
        lastname: row.lastname,
        firstname: row.firstname,
        email: row.email,
        role: row.role as Role,
    };
}

export async function createUser(db: Queryable, record: NewUserRecord): Promise<number> {
    const sql = "INSERT INTO users (lastname, firstname, email, `role`, password_hash) VALUES (?, ?, ?, ?, ?)";
    const values = [record.lastname, record.firstname, record.email, record.role, record.passwordHash];
    const [result] = await db.execute<ResultSetHeader>(sql, values);
    return result.insertId;
}

export async function getUserByEmail(db: Queryable, email: string): Promise<User | null> {
    const sql = "SELECT id, lastname, firstname, email, `role` FROM users WHERE email = ?";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [email]);
    return rows.length > 0 ? toUser(rows[0]) : null;
}