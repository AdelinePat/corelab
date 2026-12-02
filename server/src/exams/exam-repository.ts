import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import { hasNoReference } from "../databases/mysql-error-helper";
import type {
    CreatedExam,
    ExamQuestion,
    ExamListItem,
    ExamSummary,
    NewChoice,
    NewExam,
    NewExamAttempt,
} from "./exam-types";
import { ExamLessonNotFoundError } from "./exam-error";
import { toExamListItem, toExamQuestions, toExamSummary } from "./exam-mapper";

// highest version already saved for this lesson, 0 when the lesson has no exam yet
export async function findLatestExamVersion(
    db: Queryable,
    lessonId: number,
): Promise<number> {
    const sql =
        "SELECT MAX(version) AS latest_version FROM exams WHERE lesson_id = ?";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [lessonId]);

    return rows[0]?.latest_version ?? 0;
}

export async function saveNewExam(
    db: Queryable,
    exam: NewExam,
    version: number,
): Promise<number> {
    const sql =
        "INSERT INTO exams (lesson_id, version, title, pass_threshold, max_score) " +
        "VALUES (?, ?, ?, ?, ?)";
    const values = [
        exam.lessonId,
        version,
        exam.title,
        exam.passThreshold,
        exam.questions.length,
    ];

    try {
        const [result] = await db.execute<ResultSetHeader>(sql, values);
        return result.insertId;
    } catch (error) {
        if (hasNoReference(error)) {
            throw new ExamLessonNotFoundError(exam.lessonId, { cause: error });
        }
        throw error;
    }
}

export async function saveNewQuestion(
    db: Queryable,
    examId: number,
    prompt: string,
): Promise<number> {
    const sql = "INSERT INTO questions (exam_id, prompt) VALUES (?, ?)";
    const [result] = await db.execute<ResultSetHeader>(sql, [examId, prompt]);

    return result.insertId;
}

export async function saveNewChoice(
    db: Queryable,
    questionId: number,
    choice: NewChoice,
): Promise<number> {
    const sql =
        "INSERT INTO choices (question_id, label, is_correct) VALUES (?, ?, ?)";
    const values = [questionId, choice.label, choice.isCorrect];
    const [result] = await db.execute<ResultSetHeader>(sql, values);

    return result.insertId;
}

// saves the exam, then its questions, then the choices of each question
export async function saveExamWithQuestions(
    db: Queryable,
    exam: NewExam,
): Promise<CreatedExam> {
    const version = (await findLatestExamVersion(db, exam.lessonId)) + 1;
    const examId = await saveNewExam(db, exam, version);

    for (const question of exam.questions) {
        const questionId = await saveNewQuestion(db, examId, question.prompt);
        for (const choice of question.choices) {
            await saveNewChoice(db, questionId, choice);
        }
    }

    return {
        examId,
        lessonId: exam.lessonId,
        version,
        passThreshold: exam.passThreshold,
    };
}

// all or nothing: if one insert fails, nothing is kept in the database
export async function createExam(
    pool: Pool,
    exam: NewExam,
): Promise<CreatedExam> {
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();
        const created = await saveExamWithQuestions(conn, exam);
        await conn.commit();
        return created;
    } catch (err) {
        try {
            await conn.rollback();
        } catch (rollbackErr) {
            // Log rollback error, but don't mask the original error
            console.error("Rollback failed:", rollbackErr);
        }
        throw err;
    } finally {
        conn.release();
    }
}

export async function findExamById(
    db: Queryable,
    examId: number,
): Promise<ExamSummary | null> {
    const sql =
        "SELECT id, lesson_id, version, title, pass_threshold, max_score FROM exams " +
        "WHERE id = ?";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [examId]);

    return rows.length > 0 ? toExamSummary(rows[0]) : null;
}

// changes only this exam version; past attempts keep their own "passed" value
export async function updateExamPassThreshold(
    db: Queryable,
    examId: number,
    passThreshold: number,
): Promise<void> {
    const sql = "UPDATE exams SET pass_threshold = ? WHERE id = ?";
    await db.execute<ResultSetHeader>(sql, [passThreshold, examId]);
}

// questions and choices of one exam, in the order they were imported
export async function findQuestionsByExamId(
    db: Queryable,
    examId: number,
): Promise<ExamQuestion[]> {
    const sql =
        "SELECT q.id AS question_id, q.prompt, " +
        "c.id AS choice_id, c.label, c.is_correct " +
        "FROM questions q " +
        "INNER JOIN choices c ON c.question_id = q.id " +
        "WHERE q.exam_id = ? " +
        "ORDER BY q.id, c.id";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [examId]);

    return toExamQuestions(rows);
}

// current exam of a lesson = its highest version, null when the lesson has no exam
export async function findLatestExamByLessonId(
    db: Queryable,
    lessonId: number,
): Promise<ExamSummary | null> {
    const sql =
        "SELECT id, lesson_id, version, title, pass_threshold, max_score FROM exams " +
        "WHERE lesson_id = ? ORDER BY version DESC LIMIT 1";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [lessonId]);

    return rows.length > 0 ? toExamSummary(rows[0]) : null;
}

// true when the student passed at least one version of this lesson's exam
export async function hasPassedLessonExam(
    db: Queryable,
    userId: number,
    lessonId: number,
): Promise<boolean> {
    const sql =
        "SELECT 1 FROM exam_attempts a " +
        "INNER JOIN exams e ON e.id = a.exam_id " +
        "WHERE a.user_id = ? AND e.lesson_id = ? AND a.passed = TRUE " +
        "LIMIT 1";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [userId, lessonId]);

    return rows.length > 0;
}

// one row per submission: score and passed are frozen at that moment
export async function saveExamAttempt(
    db: Queryable,
    attempt: NewExamAttempt,
): Promise<number> {
    const sql =
        "INSERT INTO exam_attempts (user_id, exam_id, score, passed) " +
        "VALUES (?, ?, ?, ?)";
    const values = [
        attempt.userId,
        attempt.examId,
        attempt.score,
        attempt.passed,
    ];
    const [result] = await db.execute<ResultSetHeader>(sql, values);

    return result.insertId;
}

// admin list: every version of every exam, newest version first in each lesson.
// lessonId given = only that lesson. Exams of archived lessons are left out,
// like everywhere else (an archived lesson is "not found").
export async function findExams(
    db: Queryable,
    lessonId: number | null,
): Promise<ExamListItem[]> {
    const lessonFilter = lessonId === null ? "" : "AND e.lesson_id = ? ";

    const sql = ` SELECT
                    e.id,
                    e.lesson_id,
                    e.version,
                    e.title,
                    e.pass_threshold,
                    e.max_score,
                    e.created_at,
                    l.course_id,
                    l.title AS lesson_title,
                    (SELECT COUNT(*)
                        FROM questions q
                        WHERE q.exam_id = e.id)
                        AS question_count,
                    e.version = (SELECT MAX(e2.version)
                        FROM exams e2
                        WHERE e2.lesson_id = e.lesson_id) AS is_current
                    FROM exams e
                    INNER JOIN lessons l
                        ON l.id = e.lesson_id
                    WHERE l.deleted_at IS NULL ${lessonFilter}
                    ORDER BY l.course_id, l.\`position\`, e.lesson_id, e.version DESC`;
    const params = lessonId === null ? [] : [lessonId];
    const [rows] = await db.execute<RowDataPacket[]>(sql, params);

    return rows.map(toExamListItem);
}

// the choices the student ticked in one attempt (one row per ticked choice)
export async function saveAttemptAnswers(
    db: Queryable,
    attemptId: number,
    choiceIds: number[],
): Promise<void> {
    if (choiceIds.length === 0) return; // nothing ticked: nothing to save
    const placeholders = choiceIds.map(() => "(?, ?)").join(", ");
    const values = choiceIds.flatMap((choiceId) => [attemptId, choiceId]);
    await db.execute<ResultSetHeader>(
        `INSERT INTO exam_attempt_answers (exam_attempt_id, choice_id) VALUES ${placeholders}`,
        values,
    );
}

// the attempt AND what was ticked, all or nothing:
// an attempt is never saved without its answers
export async function recordExamAttempt(
    pool: Pool,
    attempt: NewExamAttempt,
    choiceIds: number[],
): Promise<number> {
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();
        const attemptId = await saveExamAttempt(conn, attempt);
        await saveAttemptAnswers(conn, attemptId, choiceIds);
        await conn.commit();
        return attemptId;
    } catch (err) {
        try {
            await conn.rollback();
        } catch (rollbackErr) {
            console.error("Rollback failed:", rollbackErr);
        }
        throw err;
    } finally {
        conn.release();
    }
}
