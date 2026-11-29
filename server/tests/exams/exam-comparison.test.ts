import { describe, it, expect } from "vitest";
import { hasSameQuestions } from "../../src/exams/exam-comparison";
import type { ExamQuestion, NewQuestion } from "../../src/exams/exam-types";

// what is saved in the database (with ids)
const SAVED: ExamQuestion[] = [
    {
        questionId: 1,
        prompt: "What is PHP?",
        choices: [
            { choiceId: 1, label: "A programming language", isCorrect: true },
            { choiceId: 2, label: "A database", isCorrect: false },
        ],
    },
    {
        questionId: 2,
        prompt: "What is SQL?",
        choices: [
            { choiceId: 3, label: "A query language", isCorrect: true },
            { choiceId: 4, label: "An operating system", isCorrect: false },
        ],
    },
];

// the same exam, as the importer reads it from a CSV file (no ids)
function buildImported(): NewQuestion[] {
    return SAVED.map(({ prompt, choices }) => ({
        prompt,
        choices: choices.map(({ label, isCorrect }) => ({ label, isCorrect })),
    }));
}

describe("hasSameQuestions", () => {
    it("should return true when the file has exactly the saved questions", () => {
        expect(hasSameQuestions(SAVED, buildImported())).toBe(true);
    });

    // one line per kind of change: each one makes the import a new version
    it.each<[string, (questions: NewQuestion[]) => void]>([
        ["a question text changed", (q) => { q[0].prompt = "What is PHP 8?"; }],
        ["a choice text changed", (q) => { q[0].choices[1].label = "A server"; }],
        ["a correct answer changed", (q) => { q[0].choices[1].isCorrect = true; }],
        ["a choice was added", (q) => { q[0].choices.push({ label: "A framework", isCorrect: false }); }],
        ["a choice was removed", (q) => { q[1].choices.pop(); }],
        ["a question was added", (q) => { q.push({ ...q[0] }); }],
        ["a question was removed", (q) => { q.pop(); }],
        ["the questions are in another order", (q) => { q.reverse(); }],
        ["the choices are in another order", (q) => { q[0].choices.reverse(); }],
    ])("should return false when %s", (_name, change) => {
        // Arrange
        const imported = buildImported();
        change(imported);

        // Act & Assert
        expect(hasSameQuestions(SAVED, imported)).toBe(false);
    });

    it("should return false when nothing is saved yet but the file has questions", () => {
        expect(hasSameQuestions([], buildImported())).toBe(false);
    });
});
