import type { RowDataPacket } from "mysql2/promise";
import type { ExamListItem, ExamQuestion, ExamSummary } from "./exam-types";

// database row (snake_case) -> object used in the code (camelCase)
export function toExamSummary(row: RowDataPacket): ExamSummary {
    return {
        examId: row.id,
        lessonId: row.lesson_id,
        version: row.version,
        title: row.title,
        passThreshold: row.pass_threshold,
        maxScore: Number(row.max_score),
    };
}

export function toExamListItem(row: RowDataPacket): ExamListItem {
    return {
        ...toExamSummary(row),
        courseId: row.course_id,
        lessonTitle: row.lesson_title,
        questionCount: Number(row.question_count), // COUNT(*) can come back as a string
        isCurrent: Boolean(row.is_current), // MySQL gives 0 / 1
        createdAt: row.created_at,
    };
}

// one row per choice (question columns repeated) -> one object per question
export function toExamQuestions(rows: RowDataPacket[]): ExamQuestion[] {
    const questions = new Map<number, ExamQuestion>();

    for (const row of rows) {
        let question = questions.get(row.question_id);
        if (question === undefined) {
            question = {
                questionId: row.question_id,
                prompt: row.prompt,
                choices: [],
            };
            questions.set(row.question_id, question);
        }
        question.choices.push({
            choiceId: row.choice_id,
            label: row.label,
            isCorrect: Boolean(row.is_correct), // MySQL stores booleans as 0 / 1
        });
    }

    return [...questions.values()];
}
