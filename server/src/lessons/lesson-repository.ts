import type {
    RowDataPacket,
    ResultSetHeader,
    QueryError,
} from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import type { NewLesson, Lesson } from "./lesson-types";
import { CourseNotFoundError } from "../courses/course-error";
import { hasNoReference } from "../databases/mysql-error-helper";
import { toLesson } from "./lesson-mapper";

export async function findLessonById(
    db: Queryable,
    lessonId: number,
): Promise<Lesson | null> {
    const sql =
        "SELECT id, course_id, title, `position` FROM lessons " +
        "WHERE id = ? AND deleted_at IS NULL";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [lessonId]);

    return rows.length > 0 ? toLesson(rows[0]) : null;
}

export async function saveNewLesson(
    db: Queryable,
    lesson: NewLesson,
): Promise<number> {
    const sql =
        "INSERT INTO lessons (course_id, title, `position`) VALUES (?, ?, ?)";
    const values = [lesson.courseId, lesson.title, lesson.position];

    try {
        const [result] = await db.execute<ResultSetHeader>(sql, values);
        return result.insertId;
    } catch (error) {
        if (hasNoReference(error)) {
            throw new CourseNotFoundError(lesson.courseId, { cause: error });
        }
        throw error;
    }
}

export async function hardDeleteLesson(
    db: Queryable,
    lessonId: number,
): Promise<boolean> {
    const sql = "DELETE FROM lessons WHERE id = ?";
    const [result] = await db.execute<ResultSetHeader>(sql, [lessonId]);

    return result.affectedRows > 0;
}

export async function softDeleteLessonInDb(
    db: Queryable,
    lessonId: number,
): Promise<boolean> {
    const sql =
        "UPDATE lessons SET deleted_at = NOW() " +
        "WHERE id = ? AND deleted_at IS NULL";
    const [result] = await db.execute<ResultSetHeader>(sql, [lessonId]);

    return result.affectedRows > 0;
}

export async function listLessonSummariesByCourse(
    db: Queryable,
    courseId: number,
): Promise<Lesson[]> {
    const sql =
        `SELECT id, course_id, title, \`position\`
        FROM lessons 
        WHERE course_id = ? AND deleted_at IS NULL 
        ORDER BY \`position\` ASC`;
    const [rows] = await db.execute<RowDataPacket[]>(sql, [courseId]);

    return rows.map(toLesson);
}

export async function updateLessonInDb(db: Queryable, lesson: Lesson) {
    const sql = `UPDATE
                    lessons
                SET
                    course_id = ?,
                    title = ?,
                    \`position\` = ?,
                    updated_at = NOW()
                WHERE id = ? AND deleted_at IS NULL`;
    try {
        await db.execute<ResultSetHeader>(sql, [
            lesson.courseId,
            lesson.title,
            lesson.position,
            lesson.id,
        ]);
    } catch (error) {
        if (hasNoReference(error)) {
            throw new CourseNotFoundError(lesson.courseId, { cause: error });
        }
        throw error
    }
    return await findLessonById(db, lesson.id)
}
