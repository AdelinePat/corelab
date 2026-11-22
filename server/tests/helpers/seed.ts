// tests/helpers/seed.ts
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";

// a union instead of string: the table name is concatenated into the SQL
type SeededTable = "courses" | "classes" | "exams" | "users";

export async function loadSeedIds(
    db: Pool | PoolConnection,
    table: SeededTable,
): Promise<Set<number>> {
    const [rows] = await db.execute<RowDataPacket[]>(
        `SELECT id FROM ${table}`,
    );
    return new Set(rows.map((r) => r.id));
}

export function withoutSeed<T extends { id: number }>(
    rows: T[],
    seed: Set<number>,
): T[] {
    return rows.filter((r) => !seed.has(r.id));
}