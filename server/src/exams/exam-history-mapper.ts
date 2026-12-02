import type { RowDataPacket } from "mysql2/promise";
import type {
    AttemptQuestion,
    CourseExamHistory,
    ExamAttempt,
    ExamAttemptLine,
} from "./exam-history-types";
import type { ExamQuestion } from "./exam-types";

// a row of exam_attempts joined with its exam → an attempt for the API
export function toExamAttempt(row: RowDataPacket): ExamAttempt {
    return {
        id: row.attempt_id,
        examId: row.exam_id,
        examVersion: row.exam_version,
        userId: row.user_id,
        score: Number(row.score), // DECIMAL arrives as a string
        maxScore: row.max_score,
        passed: Boolean(row.passed), // MySQL stores booleans as 0 / 1
        submittedAt: row.submitted_at,
    };
}

export function toExamAttemptLine(row: RowDataPacket): ExamAttemptLine {
    return {
        course: { id: row.course_id, title: row.course_title },
        lesson: { id: row.lesson_id, title: row.lesson_title, position: row.lesson_position },
        attempt: toExamAttempt(row),
    };
}

// flat lines (already sorted: course, lesson, newest attempt first) →
// courses that contain their lessons that contain their attempts
export function groupExamHistory(lines: ExamAttemptLine[]): CourseExamHistory[] {
    const courses: CourseExamHistory[] = [];
    for (const { course, lesson, attempt } of lines) {
        let lastCourse = courses[courses.length - 1];
        if (lastCourse?.id !== course.id) {
            lastCourse = { ...course, lessons: [] };
            courses.push(lastCourse);
        }
        let lastLesson = lastCourse.lessons[lastCourse.lessons.length - 1];
        if (lastLesson?.id !== lesson.id) {
            lastLesson = { ...lesson, attempts: [] };
            lastCourse.lessons.push(lastLesson);
        }
        lastLesson.attempts.push(attempt);
    }
    return courses;
}

// the questions of the exam + the choices the student ticked → each choice with "selected"
export function markSelectedChoices(
    questions: ExamQuestion[],
    selectedChoiceIds: Set<number>,
): AttemptQuestion[] {
    return questions.map((question) => ({
        ...question,
        choices: question.choices.map((choice) => ({
            ...choice,
            selected: selectedChoiceIds.has(choice.choiceId),
        })),
    }));
}
