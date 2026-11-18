import type { RowDataPacket } from 'mysql2/promise';
import type { ExamSummary } from './exam-types';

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
