import { describe, it, expect } from 'vitest';
import { parseExamQuestions } from './exam-importer';

describe('parseExamQuestions', () => {
    const header = ['question_number', 'question', 'choice', 'is_correct'];

    it('should return the questions in file order when the file is valid', () => {
        const rows = [
            header,
            ['1', 'What is PHP?', 'A programming language', 'true'],
            ['1', 'What is PHP?', 'A database', 'false'],
            ['1', 'What is PHP?', 'A web server', 'false'],
            ['2', 'What is SQL?', 'A query language', 'true'],
            ['2', 'What is SQL?', 'A programming language', 'false'],
        ];

        expect(parseExamQuestions(rows)).toEqual({
            ok: true,
            items: [
                {
                    prompt: 'What is PHP?',
                    choices: [
                        { label: 'A programming language', isCorrect: true },
                        { label: 'A database', isCorrect: false },
                        { label: 'A web server', isCorrect: false },
                    ],
                },
                {
                    prompt: 'What is SQL?',
                    choices: [
                        { label: 'A query language', isCorrect: true },
                        { label: 'A programming language', isCorrect: false },
                    ],
                },
            ],
        });
    });
});
