import { type ColumnsIndex } from './import-columns';
import { Role, type NewUser } from '../user-types';

function parseIsoDate(cell: string): Date | undefined {
    // 1. the shape must be exactly YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cell)) return undefined;

    // 2. "...T00:00:00Z" pins it to UTC, so no timezone shift
    const date = new Date(`${cell}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return undefined;

    // 3. round-trip: rejects days that don't exist (2000-02-31)
    if (date.toISOString().slice(0, 10) !== cell) return undefined;

    return date;
}

export function buildUser(row: string[], columns: ColumnsIndex): NewUser {
    const roleCell =
        columns.role === undefined
            ? ''
            : (row[columns.role]?.trim().toLowerCase() ?? '');

    return {
        lastname: row[columns.lastname]?.trim() ?? '',
        firstname: row[columns.firstname]?.trim() ?? '',
        email: row[columns.email]?.trim() ?? '',
        dateOfBirth: parseIsoDate(row[columns.dateOfBirth]?.trim() ?? ''),
        role: roleCell === '' ? Role.Student : (roleCell as Role),
    };
}
