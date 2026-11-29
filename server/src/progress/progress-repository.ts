import type { RowDataPacket } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import type {
    CourseLessonProgress,
    StudentCourseCounts,
} from "./progress-types.ts";
import {
    toCourseLessonProgress,
    toStudentCourseCounts,
} from "./progress-mapper";

// passed / total per (student, course) for the students of a class.
// userId null = every active student of the class, otherwise only that student.
//
// Counted lessons: not archived, in a not archived course (with or without exam).
// Passed: lesson with an exam = a passed attempt on ANY version of its exam,
//         lesson without exam = marked as read (lesson_reads).
// Release dates are ignored on purpose (see progress-types.ts).
//
// LEFT JOINs: a course without lessons still gives a line (0 / 0),
// and a student of a class without active course still gives ONE line with a
// null course (the archived courses of a class never give a line).
export async function findStudentCourseCounts(
    db: Queryable,
    classId: number,
    userId: number | null,
): Promise<StudentCourseCounts[]> {
    const sql = `SELECT
                    u.id AS user_id,
                    u.firstname,
                    u.lastname,
                    c.id AS course_id,
                    c.title AS course_title,
                    COUNT(l.id) AS total,
                    COUNT(CASE WHEN EXISTS (
                            SELECT 1
                            FROM exam_attempts a
                                INNER JOIN exams e ON e.id = a.exam_id
                            WHERE a.user_id = u.id
                                AND e.lesson_id = l.id
                                AND a.passed = TRUE
                        ) OR (
                            NOT EXISTS (SELECT 1 FROM exams e WHERE e.lesson_id = l.id)
                            AND EXISTS (
                                SELECT 1
                                FROM lesson_reads r
                                WHERE r.user_id = u.id AND r.lesson_id = l.id
                            )
                        ) THEN 1 END) AS passed
                 FROM class_members cm
                    INNER JOIN users u
                        ON u.id = cm.user_id AND u.deleted_at IS NULL
                    LEFT JOIN (
                        class_courses cc
                        INNER JOIN courses c
                            ON c.id = cc.course_id AND c.deleted_at IS NULL
                    ) ON cc.class_id = cm.class_id
                    LEFT JOIN lessons l
                        ON l.course_id = c.id
                        AND l.deleted_at IS NULL
                 WHERE cm.class_id = ? AND (? IS NULL OR cm.user_id = ?)
                 GROUP BY u.id, u.firstname, u.lastname, c.id, c.title
                 ORDER BY u.lastname, u.firstname, u.id, c.id`;

    const [rows] = await db.execute<RowDataPacket[]>(sql, [
        classId,
        userId,
        userId,
    ]);

    return rows.map(toStudentCourseCounts);
}

// the same lessons as above, one line each, with the attempts of ONE student.
// courseId null = every course of the class, otherwise only that course.
//
// has_exam: the lesson has at least one exam
// max_score: points of the current (highest) version of the exam, NULL without exam
// read_at: when the student marked it as read (lessons without exam)
// passed: any passed attempt, any version
// bestScore: highest score over all attempts, all versions
// latestAttempt: the most recent attempt (ties on the date: the highest id)
export async function findLessonProgress(
    db: Queryable,
    userId: number,
    classId: number,
    courseId: number | null,
): Promise<CourseLessonProgress[]> {
    const sql = `SELECT
                    c.id AS course_id,
                    l.id AS lesson_id,
                    l.title,
                    l.position,
                    EXISTS (SELECT 1 FROM exams e WHERE e.lesson_id = l.id) AS has_exam,
                    (
                        SELECT e.max_score
                        FROM exams e
                        WHERE e.lesson_id = l.id
                        ORDER BY e.version DESC
                        LIMIT 1
                    ) AS max_score,
                    r.read_at,
                    s.attempt_count,
                    s.best_score,
                    s.passed,
                    la.score AS latest_score,
                    la.passed AS latest_passed,
                    la.submitted_at AS latest_submitted_at
                 FROM class_courses cc
                    INNER JOIN courses c
                        ON c.id = cc.course_id AND c.deleted_at IS NULL
                    INNER JOIN lessons l
                        ON l.course_id = c.id AND l.deleted_at IS NULL
                    LEFT JOIN (
                        SELECT
                            e.lesson_id,
                            COUNT(*) AS attempt_count,
                            MAX(a.score) AS best_score,
                            MAX(a.passed) AS passed
                        FROM exam_attempts a
                            INNER JOIN exams e ON e.id = a.exam_id
                        WHERE a.user_id = ?
                        GROUP BY e.lesson_id
                    ) s ON s.lesson_id = l.id
                    LEFT JOIN exam_attempts la
                        ON la.id = (
                            SELECT a2.id
                            FROM exam_attempts a2
                                INNER JOIN exams e2 ON e2.id = a2.exam_id
                            WHERE a2.user_id = ? AND e2.lesson_id = l.id
                            ORDER BY a2.submitted_at DESC, a2.id DESC
                            LIMIT 1
                        )
                    LEFT JOIN lesson_reads r
                        ON r.lesson_id = l.id AND r.user_id = ?
                 WHERE cc.class_id = ?
                    AND (? IS NULL OR c.id = ?)
                 ORDER BY c.id, l.position, l.id`;

    const [rows] = await db.execute<RowDataPacket[]>(sql, [
        userId,
        userId,
        userId,
        classId,
        courseId,
        courseId,
    ]);

    return rows.map(toCourseLessonProgress);
}