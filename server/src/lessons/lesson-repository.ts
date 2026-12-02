import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import type { NewLesson, Lesson, LessonMetadata } from "./lesson-types";
import { CourseNotFoundError } from "../courses/course-error";
import {
    hasNoReference,
    isDuplicateEntry,
} from "../databases/mysql-error-helper";
import { toLesson, toLessonMetadata } from "./lesson-mapper";
import { AlreadyExistsLessonError } from "./lesson-error";

export async function getLessonByCourseIdAndTitle(
    db: Queryable,
    courseId: number,
    title: string,
): Promise<Lesson | null> {
    const sql =
        "SELECT id, course_id, title, `position` FROM lessons " +
        "WHERE course_id = ? AND title = ? AND deleted_at IS NULL";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [courseId, title]);

    return rows.length > 0 ? toLesson(rows[0]) : null;
}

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
        if (isDuplicateEntry(error)) {
            throw new AlreadyExistsLessonError(lesson, {
                cause: error,
            });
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

// every lesson of a course that is not archived, in their order
// (same position: the oldest lesson first, so the order never changes between two calls)
export async function listLessonSummariesByCourse(
    db: Queryable,
    courseId: number,
): Promise<Lesson[]> {
    const sql = `SELECT id, course_id, title, \`position\`
        FROM lessons 
        WHERE course_id = ? AND deleted_at IS NULL 
        ORDER BY \`position\` ASC, id ASC`;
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
        throw error;
    }
    return await findLessonById(db, lesson.id);
}

// Returns the lesson only if the student is allowed to read it right now:
// their class is assigned the course, the lesson belongs to that course, neither is archived,
// and the release date of the student's class is absent or already reached.
// null = no access, whatever the reason (the caller answers 404 for all of them).
export async function findLessonAvailableToStudent(
    db: Queryable,
    userId: number,
    courseId: number,
    lessonId: number,
    now: Date,
): Promise<LessonMetadata | null> {
    const sql = `SELECT
                l.id,
                l.course_id,
                l.title,
                l.\`position\`,
                lr.available_from
             FROM lessons l
                INNER JOIN courses c
                    ON c.id = l.course_id
                INNER JOIN class_members cm
                    ON cm.user_id = ?
                INNER JOIN users u
                    ON u.id = cm.user_id AND u.deleted_at IS NULL
                INNER JOIN class_courses cc
                    ON cc.course_id = l.course_id AND cc.class_id = cm.class_id
                LEFT JOIN lesson_release lr
                    ON lr.lesson_id = l.id AND lr.class_id = cm.class_id
             WHERE l.id = ?
                AND l.course_id = ?
                AND l.deleted_at IS NULL
                AND c.deleted_at IS NULL
                AND (lr.available_from IS NULL OR lr.available_from <= ?)`;

    const [rows] = await db.execute<RowDataPacket[]>(sql, [
        userId,
        lessonId,
        courseId,
        now,
    ]);

    return rows.length > 0 ? toLessonMetadata(rows[0]) : null;
}

// lesson just before this position in the same course (archived lessons skipped)
export async function findPreviousLessonId(
    db: Queryable,
    courseId: number,
    position: number,
): Promise<number | null> {
    const sql =
        "SELECT id FROM lessons " +
        "WHERE course_id = ? AND `position` < ? AND deleted_at IS NULL " +
        "ORDER BY `position` DESC, id DESC LIMIT 1";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [courseId, position]);

    return rows.length > 0 ? rows[0].id : null;
}

// every title used in a course, archived lessons included:
// the UNIQUE (course_id, title) key does not skip them
export async function findLessonTitlesInCourse(
    db: Queryable,
    courseId: number,
): Promise<string[]> {
    const sql = "SELECT title FROM lessons WHERE course_id = ?";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [courseId]);

    return rows.map((row) => row.title);
}

// position right after the last active lesson of the course (1 for an empty course)
export async function findNextLessonPosition(
    db: Queryable,
    courseId: number,
): Promise<number> {
    const sql =
        "SELECT COALESCE(MAX(`position`), 0) + 1 AS next_position FROM lessons " +
        "WHERE course_id = ? AND deleted_at IS NULL";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [courseId]);

    return Number(rows[0].next_position);
}
