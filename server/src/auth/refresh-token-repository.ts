import type { Query, ResultSetHeader, RowDataPacket } from 'mysql2';
import { type Queryable } from '../databases/mysql-connection';
import type { RefreshToken, NewRefreshToken } from './auth-types';

function toNewRefreshToken(row: RowDataPacket): NewRefreshToken {
    return {
        userId: row.user_id,
        tokenHash: row.token_hash,
        expiresAt: row.expires_at,
    };
}

function toRefreshToken(row: RowDataPacket): RefreshToken {
    return {
        ...toNewRefreshToken(row),
        createdAt: row.created_at,
    };
}

export async function insertRefreshToken(
    db: Queryable,
    token: NewRefreshToken,
): Promise<number> {
    const sql =
        'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)';
    const [result] = await db.execute<ResultSetHeader>(sql, [
        token.userId,
        token.tokenHash,
        token.expiresAt,
    ]);
    return result.insertId;
}

export async function findRefreshToken(
    db: Queryable,
    tokenHash: string,
): Promise<RefreshToken | null> {
    const sql =
        'SELECT user_id, token_hash, expires_at, created_at FROM refresh_tokens WHERE token_hash = ?';
    const [rows] = await db.execute<RowDataPacket[]>(sql, [tokenHash]);
    return rows.length > 0 ? toRefreshToken(rows[0]) : null;
}

export async function deleteRefreshToken(
    db: Queryable,
    tokenHash: string,
): Promise<boolean> {
    const sql = 'DELETE FROM refresh_tokens WHERE token_hash = ?';
    const [result] = await db.execute<ResultSetHeader>(sql, [tokenHash]);
    return result.affectedRows > 0;
}

export async function deleteRefreshTokenByUserId(db: Queryable, userId: number): Promise<boolean> {
    const sql = 'DELETE FROM refresh_tokens WHERE user_id = ?';
    const [result] = await db.execute<ResultSetHeader>(sql, [userId]);
    return result.affectedRows > 0;
}