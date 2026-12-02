import type { RowDataPacket } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import { toExamAttemptLine } from "./exam-history-mapper";
import type { ExamAttemptLine, ExamHistoryFilter } from "./exam-history-types";

// the columns of one attempt with its exam, lesson and course (shared by both queries)
const ATTEMPT_COLUMNS =
    "a.id AS attempt_id, a.user_id, a.score, a.passed, a.submitted_at, " +
    "e.id AS exam_id, e.version AS exam_version, e.title AS exam_title, " +
    "e.pass_threshold, e.max_score, " +
    "l.id AS lesson_id, l.title AS lesson_title, l.`position` AS lesson_position, " +
    "c.id AS course_id, c.title AS course_title ";

const ATTEMPT_JOINS =
    "FROM exam_attempts a " +
    "INNER JOIN exams e ON e.id = a.exam_id " +
    "INNER JOIN lessons l ON l.id = e.lesson_id " +
    "INNER JOIN courses c ON c.id = l.course_id ";

// every attempt of one student, sorted for grouping:
// course, lesson in course order, then newest attempt first.
// Archived lessons and courses are KEPT: a history does not disappear.
export async function findExamAttemptLines(
    db: Queryable,
    userId: number,
    filter: ExamHistoryFilter,
): Promise<ExamAttemptLine[]> {
    const sql =
        `SELECT ${ATTEMPT_COLUMNS}` +
        ATTEMPT_JOINS +
        "WHERE a.user_id = ? " +
        "AND (? IS NULL OR c.id = ?) " +
        "AND (? IS NULL OR l.id = ?) " +
        "ORDER BY c.id, l.`position`, l.id, a.submitted_at DESC, a.id DESC";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [
        userId,
        filter.courseId,
        filter.courseId,
        filter.lessonId,
        filter.lessonId,
    ]);
    return rows.map(toExamAttemptLine);
}

// one attempt with its exam, lesson and course, null when it does not exist
export async function findExamAttemptRow(
    db: Queryable,
    attemptId: number,
): Promise<RowDataPacket | null> {
    const [rows] = await db.execute<RowDataPacket[]>(
        `SELECT ${ATTEMPT_COLUMNS}` + ATTEMPT_JOINS + "WHERE a.id = ?",
        [attemptId],
    );
    return rows[0] ?? null;
}

// the choices ticked in one attempt
export async function findAttemptChoiceIds(
    db: Queryable,
    attemptId: number,
): Promise<Set<number>> {
    const [rows] = await db.execute<RowDataPacket[]>(
        "SELECT choice_id FROM exam_attempt_answers WHERE exam_attempt_id = ?",
        [attemptId],
    );
    return new Set(rows.map((row) => Number(row.choice_id)));
}
