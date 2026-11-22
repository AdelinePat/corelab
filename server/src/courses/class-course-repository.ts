import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import { hasNoReference } from "../databases/mysql-error-helper";
import { CoursesNotFoundError } from "./course-error";
import { ClassNotFoundError } from "../classes/class-error";
import type { Course } from "./course-types";
import { toCourse } from "./course-mapper";
import type { LessonMetadata } from "../lessons/lesson-types";
import { toLessonMetadata } from "../lessons/lesson-mapper";

export async function assignCoursesToClassInDb(
    db: Queryable,
    classId: number,
    courseIds: Set<number>,
): Promise<void> {
    if (courseIds.size === 0) return;

    const placeHolders = Array.from(courseIds)
        .map(() => "(?, ?)")
        .join(", ");
    const sql = `INSERT INTO class_courses (class_id, course_id)
                VALUES  ${placeHolders}
                    ON DUPLICATE KEY UPDATE class_id = class_id`;

    const params: number[] = [];
    for (const courseId of courseIds) {
        params.push(classId, courseId);
    }
    try {
        await db.execute<ResultSetHeader>(sql, params);
    } catch (error) {
        if (hasNoReference(error)) {
            if (error.message.includes("fk_class_courses_class"))
                throw new ClassNotFoundError(classId);
            else throw new CoursesNotFoundError(Array.from(courseIds));
        }
        throw error;
    }
}

export async function removeCoursesFromClassInDb(
    db: Queryable,
    classId: number,
    courseIds: Set<number>,
): Promise<void> {
    if (courseIds.size === 0) return;
    const idsList = Array.from(courseIds);
    const placeholders = idsList.map(() => "?").join(", ");

    // one statement = atomic: the assignment and the release dates of its lessons go together.
    // LEFT JOINs: a course without lessons (or without release rows) is still unassigned.
    // No deleted_at filter: the release rows of archived lessons are cleaned too.
    const sql = `DELETE cc, lr
                 FROM class_courses cc
                    LEFT JOIN lessons l
                        ON l.course_id = cc.course_id
                    LEFT JOIN lesson_release lr
                        ON lr.lesson_id = l.id AND lr.class_id = cc.class_id
                 WHERE cc.class_id = ? AND cc.course_id IN (${placeholders})`;

    await db.execute<ResultSetHeader>(sql, [classId, ...idsList]);
}

export async function findCoursesByClassId(
    db: Queryable,
    classId: number,
): Promise<Course[]> {
    const sql = `SELECT c.id, c.title , c.description
                 FROM courses c
                    INNER JOIN class_courses cc
                        ON c.id = cc.course_id
                 WHERE cc.class_id = ? AND c.deleted_at IS NULL
                 ORDER BY c.id`;

    const [rows] = await db.execute<RowDataPacket[]>(sql, [classId]);

    return rows.map(toCourse);
}

export async function findAllCourseWithLessonsByCourseIdAndClassId(
    db: Queryable,
    courseId: number,
    classId: number,
): Promise<LessonMetadata[] | null> {
    const sql = `SELECT
                    l.id,
                    l.course_id,
                    l.title,
                    l.\`position\`,
                    cr.available_from
                 FROM courses c
                    LEFT JOIN lessons l 
                        ON c.id = l.course_id AND
                        l.deleted_at IS NULL
                    INNER JOIN class_courses cc 
                        ON c.id = cc.course_id
                    LEFT JOIN lesson_release cr 
                        ON l.id = cr.lesson_id AND cc.class_id = cr.class_id
                 WHERE
                    c.id = ? AND 
                    cc.class_id = ? AND 
                    c.deleted_at IS NULL
                 ORDER BY l.\`position\`, l.id`;

    const [rows] = await db.execute<RowDataPacket[]>(sql, [courseId, classId]);

    if (rows.length === 0) return null;

    return rows.map(toLessonMetadata);
}

export async function isCourseAssignedToClass(
    db: Queryable,
    classId: number,
    courseId: number,
): Promise<boolean> {
    const sql = `SELECT 1 FROM class_courses
                 WHERE class_id = ? AND course_id = ? LIMIT 1`;
    const [rows] = await db.execute<RowDataPacket[]>(sql, [classId, courseId]);

    return rows.length > 0;
}

// one row per (class, lesson): setting a date twice just moves it
export async function upsertLessonRelease(
    db: Queryable,
    classId: number,
    lessonId: number,
    availableFrom: Date,
): Promise<void> {
    const sql = `INSERT INTO lesson_release (lesson_id, class_id, available_from)
                VALUES (?, ?, ?) AS new_row
                ON DUPLICATE KEY UPDATE available_from = new_row.available_from`;

    await db.execute<ResultSetHeader>(sql, [lessonId, classId, availableFrom]);
}

// no row = no restriction = available immediately
export async function deleteLessonRelease(
    db: Queryable,
    classId: number,
    lessonId: number,
): Promise<void> {
    const sql = `DELETE FROM lesson_release WHERE lesson_id = ? AND class_id = ?`;

    await db.execute<ResultSetHeader>(sql, [lessonId, classId]);
}
