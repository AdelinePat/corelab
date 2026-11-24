import type { RowDataPacket } from "mysql2/promise";
import type { ReleasedLessonRecipient } from "./notification-types";

export function toReleasedLessonRecipient(
    row: RowDataPacket,
): ReleasedLessonRecipient {
    return {
        userId: row.user_id,
        lessonId: row.lesson_id,
        courseId: row.course_id,
        title: row.title,
    };
}
