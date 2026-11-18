import type { Pool } from 'mysql2/promise';
import { parseCsv } from '../csv/csv-parser';
import { ErrorCode } from '../errors/error-code';
import RamError from '../errors/ram-error';
import { findLessonById } from '../lessons/lesson-repository';
import { parseExamQuestions } from './importer/exam-importer';
import {
    createExam,
    findExamById,
    updateExamPassThreshold,
} from './exam-repository';
import { ExamLessonNotFoundError, ExamNotFoundError } from './exam-error';
import type { CreatedExam, ExamSettings, ExamSummary } from './exam-types';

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
