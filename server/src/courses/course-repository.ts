import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { type Queryable } from '../databases/mysql-connection';
import type { NewCourse, Course } from './course-types';

function toNewCourse(row: RowDataPacket): NewCourse {
    return {
        title: row.title,
        description: row.description,
    };
}
function toCourse(row: RowDataPacket): Course {
    return {
        ...toNewCourse(row),
        id: row.id,
    };
}

export async function findCourseById(
    db: Queryable,
    courseId: number,
): Promise<Course | null> {
    const sql =
        'SELECT id, title, description FROM courses ' +
        'WHERE id = ? AND deleted_at IS NULL';
    const [rows] = await db.execute<RowDataPacket[]>(sql, [courseId]);

    return rows.length > 0 ? toCourse(rows[0]) : null;
}

export async function saveNewCourse(
    db: Queryable,
    course: NewCourse,
): Promise<number> {
    const sql =
        'INSERT INTO courses (title, description) VALUES (?, ?)';
    const values = [course.title, course.description];

    const [result] = await db.execute<ResultSetHeader>(sql, values);
    return result.insertId;
}
