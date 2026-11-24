import type { Queryable } from "../databases/mysql-connection";
import {
    findLatestExamByLessonId,
    hasPassedLessonExam,
} from "../exams/exam-repository";
import { findPreviousLessonId } from "./lesson-repository";
import type { Lesson } from "./lesson-types";

// RAM-77: a lesson stays locked until the student passes the exam of the
// lesson just before it in the same course.
// Nothing to pass (always unlocked) when:
// - it is the first lesson of the course,
// - the previous lesson has no exam,
// - the previous exam has a threshold of 0.
// Passing ANY version of the previous exam is enough.
// Shared by the lesson routes and the exam routes, so both lock the same way.
export async function isLessonUnlockedForStudent(
    db: Queryable,
    userId: number,
    lesson: Lesson,
): Promise<boolean> {
    const previousLessonId = await findPreviousLessonId(
        db,
        lesson.courseId,
        lesson.position,
    );
    if (previousLessonId === null) return true;

    const previousExam = await findLatestExamByLessonId(db, previousLessonId);
    if (previousExam === null || previousExam.passThreshold === 0) return true;

    return hasPassedLessonExam(db, userId, previousLessonId);
}
