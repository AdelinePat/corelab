import type { RowDataPacket } from 'mysql2/promise';
import type { ExamQuestion, ExamSummary } from './exam-types';

// database row (snake_case) -> object used in the code (camelCase)
export function toExamSummary(row: RowDataPacket): ExamSummary {
    return {
        examId: row.id,
        lessonId: row.lesson_id,
        version: row.version,
        title: row.title,
        passThreshold: row.pass_threshold,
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
