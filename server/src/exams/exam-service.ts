import type { Pool } from "mysql2/promise";
import { parseCsv } from "../csv/csv-parser";
import { ErrorCode } from "../errors/error-code";
import RamError from "../errors/ram-error";
import {
    findLessonById,
    findLessonAvailableToStudent,
    findPreviousLessonId,
} from "../lessons/lesson-repository";
import type { Lesson } from "../lessons/lesson-types";
import { parseExamQuestions } from "./importer/exam-importer";
import {
    createExam,
    findExamById,
    findExams,
    findLatestExamByLessonId,
    findQuestionsByExamId,
    hasPassedLessonExam,
    saveExamAttempt,
    updateExamPassThreshold,
} from "./exam-repository";
import {
    DuplicateExamError,
    ExamLessonNotFoundError,
    ExamNotFoundError,
    InvalidAnswersError,
    LessonExamNotFoundError,
} from "./exam-error";
import { hasSameQuestions } from "./exam-comparison";
import type {
    CreatedExam,
    ExamListItem,
    ExamSettings,
    ExamSummary,
    ExamResult,
    ExamWithQuestions,
    StudentExam,
    SubmittedAnswer,
} from "./exam-types";
import { findAnswerProblems, computeScore, MAX_SCORE } from "./exam-scoring";

export async function importExamFromCsv(
    pool: Pool,
    settings: ExamSettings,
    text: string,
): Promise<CreatedExam> {
    // 1. CSV text -> rows -> questions (stops here if the file is wrong)
    const rows = parseCsv(text);
    const result = parseExamQuestions(rows);
    if (!result.ok) {
        throw new RamError(
            ErrorCode.ValidationFailed,
            "The CSV file is invalid",
            { details: result.errors },
        );
    }

    // 2. the lesson must exist and must not be deleted
    const lesson = await findLessonById(pool, settings.lessonId);
    if (lesson === null) {
        throw new ExamLessonNotFoundError(settings.lessonId);
    }

    // 3. refuse a file identical to the current version (RAM-80)
    const latest = await findLatestExamByLessonId(pool, settings.lessonId);
    if (latest !== null) {
        const savedQuestions = await findQuestionsByExamId(pool, latest.examId);
        if (hasSameQuestions(savedQuestions, result.items)) {
            throw new DuplicateExamError(settings.lessonId, latest);
        }
    }

    // 4. save everything
    return createExam(pool, { ...settings, questions: result.items });
}

export async function changeExamPassThreshold(
    pool: Pool,
    examId: number,
    passThreshold: number,
): Promise<ExamSummary> {
    // 1. the exam must exist
    const exam = await findExamById(pool, examId);
    if (exam === null) {
        throw new ExamNotFoundError(examId);
    }

    // 2. save the new threshold and send back the updated exam
    await updateExamPassThreshold(pool, examId, passThreshold);
    return { ...exam, passThreshold };
}

// admin: any exam, with the correct answers
export async function getExamForAdmin(
    pool: Pool,
    examId: number,
): Promise<ExamWithQuestions> {
    const exam = await findExamById(pool, examId);
    if (exam === null) {
        throw new ExamNotFoundError(examId);
    }

    const questions = await findQuestionsByExamId(pool, examId);
    return { ...exam, questions };
}

// the previous lesson's exam blocks this one until the student passes it.
// No previous lesson, no exam on it, or a threshold of 0: nothing to pass.
async function hasUnlockedLesson(
    pool: Pool,
    userId: number,
    lesson: Lesson,
): Promise<boolean> {
    const previousLessonId = await findPreviousLessonId(
        pool,
        lesson.courseId,
        lesson.position,
    );
    if (previousLessonId === null) return true;

    const previousExam = await findLatestExamByLessonId(pool, previousLessonId);
    if (previousExam === null || previousExam.passThreshold === 0) return true;

    return hasPassedLessonExam(pool, userId, previousLessonId);
}

// steps 1 to 4 of the student routes: the exam is the current version,
// its lesson is active, available to the student's class, and unlocked.
// Shared by "get the exam" and "submit the exam", so both check the same things.
// Every "no access" reason gives the same 404, like the student lesson route.
async function findExamAvailableToStudent(
    pool: Pool,
    userId: number,
    examId: number,
): Promise<ExamSummary> {
    // 1. the exam exists and is the current version of its lesson
    const exam = await findExamById(pool, examId);
    const latest =
        exam && (await findLatestExamByLessonId(pool, exam.lessonId));
    if (!exam || !latest || latest.examId !== exam.examId) {
        throw new ExamNotFoundError(examId);
    }

    // 2. the lesson is not archived
    const lesson = await findLessonById(pool, exam.lessonId);
    if (lesson === null) {
        throw new ExamNotFoundError(examId);
    }

    // 3. the student's class has the course and the release date is reached
    const available = await findLessonAvailableToStudent(
        pool,
        userId,
        lesson.courseId,
        lesson.id,
        new Date(),
    );
    if (available === null) {
        throw new ExamNotFoundError(examId);
    }

    // 4. the previous lesson's exam is passed
    if (!(await hasUnlockedLesson(pool, userId, lesson))) {
        throw new ExamNotFoundError(examId);
    }

    return exam;
}

// student: only the current version of an exam they can reach, without the answers.
export async function getExamForStudent(
    pool: Pool,
    userId: number,
    examId: number,
): Promise<StudentExam> {
    const exam = await findExamAvailableToStudent(pool, userId, examId);

    // 5. send the questions without saying which choices are correct
    const questions = await findQuestionsByExamId(pool, examId);
    return {
        ...exam,
        questions: questions.map((question) => ({
            questionId: question.questionId,
            prompt: question.prompt,
            choices: question.choices.map(({ choiceId, label }) => ({
                choiceId,
                label,
            })),
        })),
    };
}

// student: grade the answers and save the attempt (RAM-19)
export async function submitExam(
    pool: Pool,
    userId: number,
    examId: number,
    answers: SubmittedAnswer[],
): Promise<ExamResult> {
    // 1. same access rules as when the student opens the exam
    const exam = await findExamAvailableToStudent(pool, userId, examId);

    // 2. every question and choice sent must belong to this exam
    const questions = await findQuestionsByExamId(pool, examId);
    const problems = findAnswerProblems(questions, answers);
    if (problems.length > 0) {
        throw new InvalidAnswersError(problems);
    }

    // 3. grade with the threshold of this exam version, at this moment
    const score = computeScore(questions, answers);
    const passed = score >= exam.passThreshold;

    // 4. save the attempt (score and passed are a snapshot)
    const attemptId = await saveExamAttempt(pool, {
        userId,
        examId,
        score,
        passed,
    });

    // 5. the result, without the correct answers (they could be copied next time)
    return {
        attemptId,
        examId,
        score,
        maxScore: MAX_SCORE,
        passThreshold: exam.passThreshold,
        passed,
    };
}

// admin: the current exam of a lesson (its highest version), with the correct answers
export async function getLatestExamForAdmin(
    pool: Pool,
    lessonId: number,
): Promise<ExamWithQuestions> {
    const latest = await findLatestExamByLessonId(pool, lessonId);
    if (latest === null) {
        throw new LessonExamNotFoundError(lessonId);
    }
    return getExamForAdmin(pool, latest.examId);
}

// student: the current exam of a lesson, with the same access checks as
// getExamForStudent and without the correct answers
export async function getLatestExamForStudent(
    pool: Pool,
    userId: number,
    lessonId: number,
): Promise<StudentExam> {
    const latest = await findLatestExamByLessonId(pool, lessonId);
    if (latest === null) {
        throw new LessonExamNotFoundError(lessonId);
    }

    try {
        return await getExamForStudent(pool, userId, latest.examId);
    } catch (error) {
        // same answer as "no exam": the student must not learn the exam id
        // of a lesson they cannot reach
        if (error instanceof ExamNotFoundError) {
            throw new LessonExamNotFoundError(lessonId, { cause: error });
        }
        throw error;
    }
}

// admin: every exam (all versions), or only those of one lesson
export async function listExams(
    pool: Pool,
    lessonId: number | null,
): Promise<ExamListItem[]> {
    if (lessonId !== null) {
        // unknown or archived lesson: 404, not an empty list that would hide a typo
        const lesson = await findLessonById(pool, lessonId);
        if (!lesson) throw new ExamLessonNotFoundError(lessonId);
    }
    return findExams(pool, lessonId);
}
