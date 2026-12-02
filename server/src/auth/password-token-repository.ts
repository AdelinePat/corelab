import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import {
    PasswordTokenPurpose,
    type NewPasswordToken,
    type PasswordToken,
} from "./password-token-types";

function toPasswordToken(row: RowDataPacket): PasswordToken {
    return {
        userId: row.user_id,
        tokenHash: row.token_hash,
        purpose: row.purpose as PasswordTokenPurpose,
        expiresAt: row.expires_at,
        usedAt: row.used_at,
    };
}

export async function insertPasswordToken(
    db: Queryable,
    token: NewPasswordToken,
): Promise<number> {
    const sql =
        "INSERT INTO password_tokens (user_id, token_hash, purpose, expires_at) VALUES (?, ?, ?, ?)";
    const [result] = await db.execute<ResultSetHeader>(sql, [
        token.userId,
        token.tokenHash,
        token.purpose,
        token.expiresAt,
    ]);
    return result.insertId;
}

export async function findPasswordToken(
    db: Queryable,
    tokenHash: string,
): Promise<PasswordToken | null> {
    const sql =
        `SELECT
            user_id,
            token_hash,
            purpose,
            expires_at,
            used_at
        FROM
            password_tokens
        WHERE
            token_hash = ?`;
    const [rows] = await db.execute<RowDataPacket[]>(sql, [tokenHash]);
    return rows.length > 0 ? toPasswordToken(rows[0]) : null;
}

// Uses the token, only if it is still unused and not expired. The checks are IN the
// UPDATE, so two submits at the same time cannot both succeed: the second one changes 0 rows.
export async function consumePasswordToken(
    db: Queryable,
    tokenHash: string,
    now: Date,
): Promise<boolean> {
    const sql =
        `UPDATE
            password_tokens
        SET
            used_at = ?
        WHERE
            token_hash = ?
        AND used_at IS NULL AND expires_at > ?`;
    const [result] = await db.execute<ResultSetHeader>(sql, [now, tokenHash, now]);
    return result.affectedRows === 1;
}

// a new link replaces the old ones: every unused link of the user stops working
export async function invalidatePasswordTokensOfUser(
    db: Queryable,
    userId: number,
    now: Date,
): Promise<number> {
    const sql =
        "UPDATE password_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL";
    const [result] = await db.execute<ResultSetHeader>(sql, [now, userId]);
    return result.affectedRows;
}
