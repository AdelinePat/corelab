import type { Pool } from 'mysql2/promise';
import { parseCsv } from '../csv/csv-parser';
import { ErrorCode } from '../errors/error-code';
import RamError from '../errors/ram-error';
import { findLessonById } from '../lessons/lesson-repository';
import { parseExamQuestions } from './importer/exam-importer';
import { createExam } from './exam-repository';
import { ExamLessonNotFoundError } from './exam-error';
import type { CreatedExam, ExamSettings } from './exam-types';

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
            'The CSV file is invalid',
            { details: result.errors },
        );
    }

    // 2. the lesson must exist and must not be deleted
    const lesson = await findLessonById(pool, settings.lessonId);
    if (lesson === null) {
        throw new ExamLessonNotFoundError(settings.lessonId);
    }

    // 3. save everything
    return createExam(pool, { ...settings, questions: result.items });
}
