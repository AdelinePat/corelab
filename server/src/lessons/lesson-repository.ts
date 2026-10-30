import type {
    RowDataPacket,
    ResultSetHeader,
    QueryError,
} from 'mysql2/promise';
import { type Queryable } from '../databases/mysql-connection';
import type { NewLesson, Lesson } from './lesson-types';
import { CourseNotFoundError } from '../courses/course-error';

function toNewLesson(row: RowDataPacket): NewLesson {
    return {
        courseId: row.course_id,
        title: row.title,
        position: row.position,
    };
}
function toLesson(row: RowDataPacket): Lesson {
    return {
        ...toNewLesson(row),
        id: row.id,
    };
}

export async function findLessonById(
    db: Queryable,
    lessonId: number,
): Promise<Lesson | null> {
    const sql =
        'SELECT id, course_id, title, `position` FROM lessons ' +
        'WHERE id = ? AND deleted_at IS NULL';
    const [rows] = await db.execute<RowDataPacket[]>(sql, [lessonId]);

    return rows.length > 0 ? toLesson(rows[0]) : null;
}

function isNoCourseReference(err: unknown): err is QueryError {
    return (
        err instanceof Error &&
        'code' in err &&
        err.code === 'ER_NO_REFERENCED_ROW_2'
    );
}

export async function saveNewLesson(
    db: Queryable,
    lesson: NewLesson,
): Promise<number> {
    const sql =
        'INSERT INTO lessons (course_id, title, `position`) VALUES (?, ?, ?)';
    const values = [lesson.courseId, lesson.title, lesson.position];

    try {
        const [result] = await db.execute<ResultSetHeader>(sql, values);
        return result.insertId;
    } catch (error) {
        if (isNoCourseReference(error)) {
            throw new CourseNotFoundError(
                `Course with id ${lesson.courseId} was not found`,
                { cause: error },
            );
        }
        throw error;
    }
}

export async function hardDeleteLesson(
    db: Queryable,
    lessonId: number,
): Promise<boolean> {
    const sql = 'DELETE FROM lessons WHERE id = ?';
    const [result] = await db.execute<ResultSetHeader>(sql, [lessonId]);

    return result.affectedRows > 0;
}

export async function softDeleteLesson(
    db: Queryable,
    lessonId: number,
): Promise<boolean> {
    const sql =
        'UPDATE lessons SET deleted_at = NOW() ' +
        'WHERE id = ? AND deleted_at IS NULL';
    const [result] = await db.execute<ResultSetHeader>(sql, [lessonId]);

    return result.affectedRows > 0;
}
