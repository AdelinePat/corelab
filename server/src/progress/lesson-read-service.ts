import type { Pool } from "mysql2/promise";
import { findLatestExamByLessonId } from "../exams/exam-repository";
import { LessonNotFoundError } from "../lessons/lesson-error";
import {
    findLessonAvailableToStudent,
    findLessonById,
} from "../lessons/lesson-repository";
import { isLessonUnlockedForStudent } from "../lessons/lesson-unlock";
import { LessonHasExamError } from "./lesson-read-error";
import {
    findLessonReadAt,
    markLessonAsReadInDb,
} from "./lesson-read-repository";
import type { LessonRead } from "./lesson-read-types";

// student: "I have read this lesson" (lessons WITHOUT exam only).
// Same access rules as reading the lesson: if the student cannot open it,
// they cannot mark it either, and the answer is the same 404.
export async function markLessonAsRead(
    pool: Pool,
    userId: number,
    lessonId: number,
): Promise<LessonRead> {
    // the URL has no course id: we take the course of the lesson
    const lesson = await findLessonById(pool, lessonId);
    if (!lesson) throw new LessonNotFoundError(lessonId);

    // class, course assignment, archived flags, release date reached
    const available = await findLessonAvailableToStudent(
        pool,
        userId,
        lesson.courseId,
        lessonId,
        new Date(),
    );
    if (!available) throw new LessonNotFoundError(lessonId);

    // locked by the exam of the previous lesson: not readable, so not markable
    if (!(await isLessonUnlockedForStudent(pool, userId, available))) {
        throw new LessonNotFoundError(lessonId);
    }

    if ((await findLatestExamByLessonId(pool, lessonId)) !== null) {
        throw new LessonHasExamError(lessonId);
    }

    await markLessonAsReadInDb(pool, userId, lessonId);
    const readAt = await findLessonReadAt(pool, userId, lessonId);
    // the row was just written (or already there): null would be a bug
    if (readAt === null) throw new LessonNotFoundError(lessonId);

    return { lessonId, readAt };
}
