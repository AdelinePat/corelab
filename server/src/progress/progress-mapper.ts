import type { RowDataPacket } from "mysql2/promise";
import type {
    CourseLessonProgress,
    StudentCourseCounts,
} from "./progress-types";

// database row (snake_case) -> object used in the code (camelCase)
export function toStudentCourseCounts(row: RowDataPacket): StudentCourseCounts {
    return {
        userId: row.user_id,
        firstname: row.firstname,
        lastname: row.lastname,
        courseId: row.course_id,
        courseTitle: row.course_title,
        passed: Number(row.passed),
        total: Number(row.total),
    };
}

export function toCourseLessonProgress(
    row: RowDataPacket,
): CourseLessonProgress {
    const attemptCount = Number(row.attempt_count ?? 0); // NULL: no attempt at all

    return {
        courseId: row.course_id,
        lesson: {
            lessonId: row.lesson_id,
            title: row.title,
            position: row.position,
            passed: Boolean(row.passed), // MySQL stores booleans as 0 / 1, NULL without attempt
            attemptCount,
            bestScore: attemptCount > 0 ? Number(row.best_score) : null,
            latestAttempt:
                attemptCount > 0
                    ? {
                          score: Number(row.latest_score),
                          passed: Boolean(row.latest_passed),
                          submittedAt: row.latest_submitted_at,
                      }
                    : null,
        },
    };
}
