import type { RowDataPacket } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";

// INSERT IGNORE: the primary key (user_id, lesson_id) already exists = already read.
// Nothing changes in that case, so the first read date is kept.
export async function markLessonAsReadInDb(
    db: Queryable,
    userId: number,
    lessonId: number,
): Promise<void> {
    await db.execute(
        "INSERT IGNORE INTO lesson_reads (user_id, lesson_id) VALUES (?, ?)",
        [userId, lessonId],
    );
}

// when the student marked the lesson as read, null = never
export async function findLessonReadAt(
    db: Queryable,
    userId: number,
    lessonId: number,
): Promise<Date | null> {
    const [rows] = await db.execute<RowDataPacket[]>(
        "SELECT read_at FROM lesson_reads WHERE user_id = ? AND lesson_id = ?",
        [userId, lessonId],
    );
    return rows.length === 0 ? null : rows[0].read_at;
}
