import { describe, it, expect } from "vitest";
import { parseExamQuestions } from "../../../src/exams/importer/exam-importer";

describe("parseExamQuestions", () => {
    // first row of every CSV file: the column names
    const header = ["question_number", "question", "choice", "is_correct"];

    // ---------- the case where everything goes well ----------

    it("should return the questions in file order when the file is valid", () => {
        const rows = [
            header,
            ["1", "What is PHP?", "A programming language", "true"],
            ["1", "What is PHP?", "A database", "false"],
            ["1", "What is PHP?", "A web server", "false"],
            ["2", "What is SQL?", "A query language", "true"],
            ["2", "What is SQL?", "A programming language", "false"],
        ];

        expect(parseExamQuestions(rows)).toEqual({
            ok: true,
            items: [
                {
                    prompt: "What is PHP?",
                    choices: [
                        { label: "A programming language", isCorrect: true },
                        { label: "A database", isCorrect: false },
                        { label: "A web server", isCorrect: false },
                    ],
                },
                {
                    prompt: "What is SQL?",
                    choices: [
                        { label: "A query language", isCorrect: true },
                        { label: "A programming language", isCorrect: false },
                    ],
                },
            ],
        });
    });

    // ---------- the cases where the file is wrong ----------

    // no row at all, not even the header
    it('should return a "file is empty" error when there are no rows', () => {
        expect(parseExamQuestions([])).toEqual({
            ok: false,
            errors: [{ line: 1, message: "file is empty" }],
        });
    });

    // the header is there, but no question under it
    it('should return a "no questions in file" error when there is only the header', () => {
        expect(parseExamQuestions([header])).toEqual({
            ok: false,
            errors: [{ line: 1, message: "no questions in file" }],
        });
    });

    // the "choice" column was forgotten in the header
    it("should report the missing column when a required column is absent", () => {
        const rows = [
            ["question_number", "question", "is_correct"],
            ["1", "What is PHP?", "true"],
        ];

        expect(parseExamQuestions(rows)).toEqual({
            ok: false,
            errors: [{ line: 1, message: "missing column: choice" }],
        });
    });

    // business rule: only one correct answer per question
    // business rule: several correct answers are allowed
    it("should accept a question with several correct choices", () => {
        const rows = [
            header,
            ["1", "What is PHP?", "A programming language", "true"],
            ["1", "What is PHP?", "A scripting language", "true"],
            ["1", "What is PHP?", "A database", "false"],
        ];

        expect(parseExamQuestions(rows)).toEqual({
            ok: true,
            items: [
                {
                    prompt: "What is PHP?",
                    choices: [
                        { label: "A programming language", isCorrect: true },
                        { label: "A scripting language", isCorrect: true },
                        { label: "A database", isCorrect: false },
                    ],
                },
            ],
        });
    });

    // business rule: at least one correct answer
    it("should report the question when it has no correct choice", () => {
        const rows = [
            header,
            ["1", "What is PHP?", "A database", "false"],
            ["1", "What is PHP?", "A web server", "false"],
        ];

        expect(parseExamQuestions(rows)).toEqual({
            ok: false,
            errors: [
                {
                    line: 2,
                    message: "question 1 must have at least one correct choice",
                },
            ],
        });
    });

    // business rule: at least one incorrect answer
    it("should report the question when all its choices are correct", () => {
        const rows = [
            header,
            ["1", "What is PHP?", "A programming language", "true"],
            ["1", "What is PHP?", "A scripting language", "true"],
        ];

        expect(parseExamQuestions(rows)).toEqual({
            ok: false,
            errors: [
                {
                    line: 2,
                    message:
                        "question 1 must have at least one incorrect choice",
                },
            ],
        });
    });
    // business rule: a question needs at least 2 choices
    it("should report the question when it has only one choice", () => {
        const rows = [
            header,
            ["1", "What is PHP?", "A programming language", "true"],
        ];

        expect(parseExamQuestions(rows)).toEqual({
            ok: false,
            errors: [
                { line: 2, message: "question 1 needs at least 2 choices" },
            ],
        });
    });
});
