import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import type { NewCourse, Course, CourseWithActiveFlag } from "./course-types";
import { toCourse, toCourseWithActiveFlag } from "./course-mapper";
import { isDuplicateEntry } from "../databases/mysql-error-helper";
import { AlreadyExistsCourseError } from "./course-error";

export async function findCourseById(
    db: Queryable,
    courseId: number,
): Promise<Course | null> {
    const sql =
        "SELECT id, title, `description` FROM courses " +
        "WHERE id = ? AND deleted_at IS NULL";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [courseId]);

    return rows.length > 0 ? toCourse(rows[0]) : null;
}

export async function findActiveCoursesByIds(
    db: Queryable,
    courseIds: Set<number>,
): Promise<Course[]> {
    if (courseIds.size === 0) return [];
    const idsList = Array.from(courseIds);

    const placeholders = idsList.map(() => "?").join(", ");

    const sql = `SELECT id, title, \`description\` 
        FROM courses
        WHERE id IN (${placeholders})
            AND deleted_at IS NULL 
        ORDER BY id`;
    const [rows] = await db.execute<RowDataPacket[]>(sql, idsList);

    return rows.map(toCourse);
}

export async function findAllCoursesByIds(
    db: Queryable,
    courseIds: Set<number>,
): Promise<CourseWithActiveFlag[]> {
    if (courseIds.size === 0) return [];
    const idsList = Array.from(courseIds);

    const placeholders = idsList.map(() => "?").join(", ");

    const sql = `SELECT id, title, \`description\`, deleted_at 
        FROM courses
        WHERE id IN (${placeholders})
        ORDER BY id`;
    const [rows] = await db.execute<RowDataPacket[]>(sql, idsList);

    return rows.map(toCourseWithActiveFlag);
}

export async function findAllActiveCourses(db: Queryable): Promise<Course[]> {
    const sql =
        "SELECT id, title, `description` FROM courses " +
        "WHERE deleted_at IS NULL ORDER BY id";
    const [rows] = await db.execute<RowDataPacket[]>(sql);

    return rows.map(toCourse);
}

export async function saveNewCourse(
    db: Queryable,
    course: NewCourse,
): Promise<number> {
    const sql = "INSERT INTO courses (title, `description`) VALUES (?, ?)";
    const values = [course.title, course.description];
    try {
        const [result] = await db.execute<ResultSetHeader>(sql, values);
        return result.insertId;
    } catch (error) {
        if (isDuplicateEntry(error)) {
            throw new AlreadyExistsCourseError(course.title, { cause: error });
        }
        throw error;
    }
}

export async function softDeleteCourse(
    db: Queryable,
    courseId: number,
): Promise<void> {
    const sql = "UPDATE courses SET deleted_at = NOW() WHERE id = ?";
    await db.execute<ResultSetHeader>(sql, [courseId]);
}
