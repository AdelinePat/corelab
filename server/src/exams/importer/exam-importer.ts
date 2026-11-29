// parsed CSV rows -> validate rows -> list of questions (with their choices) + errors
import { type ImportError, type ImportResult } from "../../csv/import-result";
import { type NewQuestion } from "../exam-types";

export const EXAM_COLUMNS = [
    "question_number",
    "question",
    "choice",
    "is_correct",
];
export const MIN_CHOICES_PER_QUESTION = 2;

// position of each column in the file, so the columns can be in any order
type ColumnPositions = {
    questionNumber: number;
    question: number;
    choice: number;
    isCorrect: number;
};

// a question being built, plus the line where it first appears (for error messages)
type QuestionDraft = NewQuestion & { line: number };

function resolveExamColumns(
    headerRow: string[],
    errors: ImportError[],
): ColumnPositions | undefined {
    const header = headerRow.map((cell) => cell.trim().toLowerCase());

    for (const name of EXAM_COLUMNS) {
        if (!header.includes(name)) {
            errors.push({ line: 1, message: `missing column: ${name}` });
        }
    }
    if (errors.length > 0) {
        return undefined;
    }

    return {
        questionNumber: header.indexOf("question_number"),
        question: header.indexOf("question"),
        choice: header.indexOf("choice"),
        isCorrect: header.indexOf("is_correct"),
    };
}

function parseBoolean(cell: string): boolean | undefined {
    const value = cell.toLowerCase();
    if (value === "true") return true;
    if (value === "false") return false;
    return undefined;
}

// business rules that need the whole question, not a single row
function checkQuestion(number: string, draft: QuestionDraft): ImportError[] {
    const errors: ImportError[] = [];
    const correctCount = draft.choices.filter(
        (choice) => choice.isCorrect,
    ).length;

    if (draft.choices.length < MIN_CHOICES_PER_QUESTION) {
        errors.push({
            line: draft.line,
            message: `question ${number} needs at least ${MIN_CHOICES_PER_QUESTION} choices`,
        });
    }
    if (correctCount === 0) {
        errors.push({
            line: draft.line,
            message: `question ${number} must have at least one correct choice`,
        });
    }

    if (
        draft.choices.length >= MIN_CHOICES_PER_QUESTION &&
        correctCount === draft.choices.length
    ) {
        errors.push({
            line: draft.line,
            message: `question ${number} must have at least one incorrect choice`,
        });
    }
    return errors;
}

export function parseExamQuestions(
    rows: string[][],
): ImportResult<NewQuestion> {
    const headerRow = rows[0];
    if (headerRow === undefined) {
        return { ok: false, errors: [{ line: 1, message: "file is empty" }] };
    }
    if (rows.length === 1) {
        return {
            ok: false,
            errors: [{ line: 1, message: "no questions in file" }],
        };
    }

    const errors: ImportError[] = [];
    const columns = resolveExamColumns(headerRow, errors);
    if (columns === undefined) {
        return { ok: false, errors };
    }

    // key = question_number, value = the question being built
    const drafts = new Map<string, QuestionDraft>();

    for (const [index, row] of rows.slice(1).entries()) {
        const line = index + 2; // skip header row
        const number = row[columns.questionNumber]?.trim() ?? "";
        const prompt = row[columns.question]?.trim() ?? "";
        const label = row[columns.choice]?.trim() ?? "";
        const isCorrect = parseBoolean(row[columns.isCorrect]?.trim() ?? "");

        const messages: string[] = [];
        if (!/^[1-9]\d*$/.test(number)) {
            messages.push("question_number must be a positive whole number");
        }
        if (prompt === "") messages.push("question is empty");
        if (label === "") messages.push("choice is empty");
        if (isCorrect === undefined) {
            messages.push("is_correct must be true or false");
        }
        if (messages.length > 0 || isCorrect === undefined) {
            errors.push(...messages.map((message) => ({ line, message })));
            continue;
        }

        const draft = drafts.get(number);
        if (draft === undefined) {
            drafts.set(number, {
                line,
                prompt,
                choices: [{ label, isCorrect }],
            });
        } else if (draft.prompt !== prompt) {
            errors.push({
                line,
                message: `question ${number} has a different text than on line ${draft.line}`,
            });
        } else {
            draft.choices.push({ label, isCorrect });
        }
    }

    for (const [number, draft] of drafts) {
        errors.push(...checkQuestion(number, draft));
    }

    if (errors.length > 0) {
        return { ok: false, errors };
    }
    return {
        ok: true,
        items: [...drafts.values()].map(({ prompt, choices }) => ({
            prompt,
            choices,
        })),
    };
}
