import type { RowDataPacket, ResultSetHeader, Query } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import type { NewClassRoom, ClassRoom } from "./class-types";
import { ClassAlreadyExistsError, ClassesNotFoundError } from "./class-error";
import { isDuplicateEntry } from "../databases/mysql-error-helper";
import { toClass } from "./class-mapper";
import { hasNoReference } from "../databases/mysql-error-helper";

export async function findClassById(
    db: Queryable,
    classId: number,
): Promise<ClassRoom | null> {
    const sql = "SELECT id, name FROM classes WHERE id = ?";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [classId]);

    return rows.length > 0 ? toClass(rows[0]) : null;
}

export async function findAllClasses(db: Queryable): Promise<ClassRoom[]> {
    const sql = `SELECT id, name FROM classes ORDER BY id`;
    const [rows] = await db.execute<RowDataPacket[]>(sql);
    return rows.map(toClass);
}

export async function findClassByName(
    db: Queryable,
    className: string,
): Promise<ClassRoom | null> {
    const sql = "SELECT id, name FROM classes WHERE name = ?";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [className]);

    return rows.length > 0 ? toClass(rows[0]) : null;
}

export async function saveNewClass(
    db: Queryable,
    currentClass: NewClassRoom,
): Promise<number> {
    const sql = "INSERT INTO classes (name) VALUES (?)";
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

export async function editClassInDb(
    db: Queryable,
    classRoom: ClassRoom,
): Promise<boolean> {
    const sql = "UPDATE classes SET name = ? WHERE id = ?";
    try {
        const [result] = await db.execute<ResultSetHeader>(sql, [
            classRoom.name,
            classRoom.id,
        ]);
        return result.affectedRows > 0;
    } catch (e) {
        if ((e as { code?: string }).code === "ER_DUP_ENTRY")
            throw new ClassAlreadyExistsError(classRoom.name);
        throw e;
    }
}
