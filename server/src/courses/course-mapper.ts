import type { RowDataPacket } from "mysql2/promise";
import type { Course, CourseWithActiveFlag, NewCourse } from "./course-types";

export function toNewCourse(row: RowDataPacket): NewCourse {
    return {
        title: row.title,
        description: row.description,
    };
}

export function toCourse(row: RowDataPacket): Course {
    return {
        ...toNewCourse(row),
        id: row.id,
    };
}

export function toCourseWithActiveFlag(row: RowDataPacket): CourseWithActiveFlag {
    return {
        ...toCourse(row),
        isActive: row.deleted_at === null,
    };
}