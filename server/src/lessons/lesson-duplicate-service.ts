import type { Pool, PoolConnection } from "mysql2/promise";
import type { Db } from "mongodb";
import {
    findLessonById,
    findLessonTitlesInCourse,
    findNextLessonPosition,
    saveNewLesson,
} from "./lesson-repository";
import {
    deleteLessonContent,
    findLessonContentByLessonId,
    saveNewLessonContent,
} from "./lesson-content-repository";
import { findCourseById } from "../courses/course-repository";
import {
    findLatestExamByLessonId,
    findQuestionsByExamId,
    saveExamWithQuestions,
} from "../exams/exam-repository";
import { CourseNotFoundError } from "../courses/course-error";
import { LessonNotFoundError } from "./lesson-error";
import { pickCopyTitle } from "./lesson-copy-title";
import type { Lesson } from "./lesson-types";
import type { DuplicatedLesson } from "./lesson-duplicate-types";
import type { ExamQuestion, ExamSummary, NewExam } from "../exams/exam-types";

// the current MCQ version of the source, rebuilt as a new exam for the copy
// (new ids everywhere: the copy never shares a question or a choice with the source)
export function toExamCopy(
    exam: ExamSummary,
    questions: ExamQuestion[],
    targetLessonId: number,
): NewExam {
    return {
        lessonId: targetLessonId,
        title: exam.title,
        passThreshold: exam.passThreshold,
        questions: questions.map((question) => ({
            prompt: question.prompt,
            choices: question.choices.map((choice) => ({
                label: choice.label,
                isCorrect: choice.isCorrect,
            })),
        })),
    };
}

// new lesson row: free title, placed last in the target course
async function insertLessonCopy(
    conn: PoolConnection,
    source: Lesson,
    courseId: number,
): Promise<Lesson> {
    const takenTitles = await findLessonTitlesInCourse(conn, courseId);
    const lesson = {
        courseId,
        title: pickCopyTitle(source.title, takenTitles),
        position: await findNextLessonPosition(conn, courseId),
    };
    const id = await saveNewLesson(conn, lesson);
    return { id, ...lesson };
}

// copies only the current version (the old ones only matter for past attempts).
// false when the source has no MCQ.
async function copyCurrentExam(
    conn: PoolConnection,
    sourceLessonId: number,
    targetLessonId: number,
): Promise<boolean> {
    const exam = await findLatestExamByLessonId(conn, sourceLessonId);
    if (!exam) return false;

    const questions = await findQuestionsByExamId(conn, exam.examId);
    await saveExamWithQuestions(conn, toExamCopy(exam, questions, targetLessonId));
    return true;
}

// Copies a lesson (content + current MCQ) into a course, the same one by default.
// Not copied: release dates (they belong to classes), reads and attempts (they belong to students).
// All or nothing: the SQL part is one transaction, and the Mongo content is removed if it fails.
export async function duplicateLesson(
    pool: Pool,
    db: Db,
    lessonId: number,
    targetCourseId?: number,
): Promise<DuplicatedLesson> {
    const source = await findLessonById(pool, lessonId);
    if (!source) throw new LessonNotFoundError(lessonId);

    const courseId = targetCourseId ?? source.courseId;
    if (!(await findCourseById(pool, courseId))) {
        throw new CourseNotFoundError(courseId);
    }

    const content = await findLessonContentByLessonId(db, lessonId);
    const conn = await pool.getConnection();
    let copiedContentOf: number | null = null; // id of the copy once its Mongo content exists

    try {
        await conn.beginTransaction();
        const lesson = await insertLessonCopy(conn, source, courseId);
        const examCopied = await copyCurrentExam(conn, lessonId, lesson.id);
        if (content) {
            await saveNewLessonContent(db, lesson.id, content.blocks);
            copiedContentOf = lesson.id;
        }
        await conn.commit();
        return { ...lesson, examCopied };
    } catch (error) {
        await conn
            .rollback()
            .catch((rollbackError) => console.log({ rollbackError }, "rollback failed"));
        if (copiedContentOf !== null) {
            await deleteLessonContent(db, copiedContentOf).catch((cleanupError) =>
                console.log({ cleanupError }, "mongo cleanup failed"),
            );
        }
        throw error;
    } finally {
        conn.release();
    }
}
