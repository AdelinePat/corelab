import type { Pool } from "mysql2/promise";
import { findUserById } from "../users/user-repository";
import { UsersDoesNotExistError } from "../users/user-error";
import { Role } from "../users/user-types";
import { ExamAttemptNotFoundError } from "./exam-history-error";
import {
    groupExamHistory,
    markSelectedChoices,
    toExamAttempt,
} from "./exam-history-mapper";
import {
    findAttemptChoiceIds,
    findExamAttemptLines,
    findExamAttemptRow,
} from "./exam-history-repository";
import type {
    ExamAttemptDetail,
    ExamHistory,
    ExamHistoryFilter,
} from "./exam-history-types";
import { findQuestionsByExamId } from "./exam-repository";

// student: my own attempts (the id comes from the token, never from the URL)
export async function getMyExamHistory(
    pool: Pool,
    userId: number,
    filter: ExamHistoryFilter,
): Promise<ExamHistory> {
    const lines = await findExamAttemptLines(pool, userId, filter);
    return { userId, courses: groupExamHistory(lines) };
}

// admin: the attempts of one student. An admin or an archived user is "not found"
// (same rule as GET /api/users/:userId/progress)
export async function getStudentExamHistory(
    pool: Pool,
    userId: number,
    filter: ExamHistoryFilter,
): Promise<ExamHistory> {
    const user = await findUserById(pool, userId);
    if (!user || user.role !== Role.Student) {
        throw new UsersDoesNotExistError(new Set([userId]));
    }
    return getMyExamHistory(pool, userId, filter);
}

// admin only: one attempt with, for every choice, "ticked or not" and "right or not".
// Never for a student: the right answers could be copied for the next attempt.
export async function getExamAttemptDetail(
    pool: Pool,
    attemptId: number,
): Promise<ExamAttemptDetail> {
    const row = await findExamAttemptRow(pool, attemptId);
    if (!row) throw new ExamAttemptNotFoundError(attemptId);

    const attempt = toExamAttempt(row);
    // the questions of the version the student took, not of the current version
    const questions = await findQuestionsByExamId(pool, attempt.examId);
    const selected = await findAttemptChoiceIds(pool, attemptId);

    return {
        attempt,
        course: { id: row.course_id, title: row.course_title },
        lesson: { id: row.lesson_id, title: row.lesson_title },
        exam: {
            examId: attempt.examId,
            title: row.exam_title,
            version: attempt.examVersion,
            passThreshold: row.pass_threshold,
        },
        answersRecorded: selected.size > 0,
        questions: markSelectedChoices(questions, selected),
    };
}
