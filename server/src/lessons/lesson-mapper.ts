import type { RowDataPacket } from "mysql2/promise";
import type { Lesson, LessonMetadata, NewLesson } from "./lesson-types";

export function toNewLesson(row: RowDataPacket): NewLesson {
    return {
        courseId: row.course_id,
        title: row.title,
        position: row.position,
    };
}

export function toLesson(row: RowDataPacket): Lesson {
    return {
        ...toNewLesson(row),
        id: row.id,
    };
}

export function toLessonMetadata(row: RowDataPacket): LessonMetadata {
    return {
        ...toLesson(row),
        availableFrom: row.available_from,
    };
}
