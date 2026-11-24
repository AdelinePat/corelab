import type { RowDataPacket } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import type { ReleasedLessonRecipient } from "./notification-types";
import { toReleasedLessonRecipient } from "./notification-mapper";

// Every (student, lesson) pair where the lesson opened for the student's class
// between "from" (excluded) and "to" (included).
// Same filters as the student lesson route: lesson and course not archived,
// course assigned to the class, active student.
export async function findStudentsOfReleasedLessons(
    db: Queryable,
    from: Date,
    to: Date,
): Promise<ReleasedLessonRecipient[]> {
    const sql = `SELECT
                    cm.user_id,
                    l.id AS lesson_id,
                    l.course_id,
                    l.title
                FROM lesson_release lr
                    INNER JOIN lessons l
                        ON l.id = lr.lesson_id AND l.deleted_at IS NULL
                    INNER JOIN courses c
                        ON c.id = l.course_id AND c.deleted_at IS NULL
                    INNER JOIN class_courses cc
                        ON cc.class_id = lr.class_id AND cc.course_id = l.course_id
                    INNER JOIN class_members cm
                        ON cm.class_id = lr.class_id
                    INNER JOIN users u
                        ON u.id = cm.user_id AND u.deleted_at IS NULL AND u.\`role\` = 'student'
                WHERE lr.available_from > ? AND lr.available_from <= ?
                ORDER BY cm.user_id, l.course_id, l.\`position\``;
    const [rows] = await db.execute<RowDataPacket[]>(sql, [from, to]);

    return rows.map(toReleasedLessonRecipient);
}
