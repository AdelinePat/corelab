import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { type Queryable } from '../databases/mysql-connection';
import type { NewClassRoom, ClassRoom } from './class-types';
import { ClassAlreadyExistsError } from './class-error';
import { isDuplicateEntry } from '../databases/mysql-error-helper';

function toNewClass(row: RowDataPacket): NewClassRoom {
    return {
        name: row.name,
    };
}

function toClass(row: RowDataPacket): ClassRoom {
    return {
        ...toNewClass(row),
        id: row.id,
    };
}

export async function findClassById(
    db: Queryable,
    classId: number,
): Promise<ClassRoom | null> {
    const sql = 'SELECT id, name FROM classes WHERE id = ?';
    const [rows] = await db.execute<RowDataPacket[]>(sql, [classId]);

    return rows.length > 0 ? toClass(rows[0]) : null;
}

export async function findClassByName(
    db: Queryable,
    className: string,
): Promise<ClassRoom | null> {
    const sql = 'SELECT id, name FROM classes WHERE name = ?';
    const [rows] = await db.execute<RowDataPacket[]>(sql, [className]);

    return rows.length > 0 ? toClass(rows[0]) : null;
}

export async function saveNewClass(
    db: Queryable,
    currentClass: NewClassRoom,
): Promise<number> {
    const sql = 'INSERT INTO classes (name) VALUES (?)';
    const values = [currentClass.name];

    try {
        const [result] = await db.execute<ResultSetHeader>(sql, values);
        return result.insertId;
    } catch (error) {
        if (isDuplicateEntry(error))
            throw new ClassAlreadyExistsError(currentClass.name);
        throw error;
    }
}
