import { describe, it, expect } from "vitest";
import {
    scoreQuestion,
    computeScore,
    findAnswerProblems,
} from "../../src/exams/exam-scoring";
import type { ExamQuestion } from "../../src/exams/exam-types";

// question 1: 2 correct choices (1, 2) and 2 wrong ones (3, 4)
const TWO_CORRECT: ExamQuestion = {
    questionId: 1,
    prompt: "Which are programming languages?",
    choices: [
        { choiceId: 1, label: "PHP", isCorrect: true },
        { choiceId: 2, label: "Python", isCorrect: true },
        { choiceId: 3, label: "HTML", isCorrect: false },
        { choiceId: 4, label: "MySQL", isCorrect: false },
    ],
};

// question 2: 1 correct choice (5) and 1 wrong one (6)
const ONE_CORRECT: ExamQuestion = {
    questionId: 2,
    prompt: "What is SQL?",
    choices: [
        { choiceId: 5, label: "A query language", isCorrect: true },
        { choiceId: 6, label: "An operating system", isCorrect: false },
    ],
};

describe("scoreQuestion", () => {
    // one line per case: what the student ticks, how many points they get
    it.each<[string, number[], number]>([
        ["every correct choice", [1, 2], 1],
        ["half of the correct choices", [1], 0.5],
        ["a correct and a wrong choice", [1, 3], 0],
        ["every choice, to try their luck", [1, 2, 3, 4], 0],
        ["only a wrong choice", [3], 0],
        ["nothing", [], 0],
        ["the same correct choice twice", [1, 1], 0.5],
    ])(
        "should give the right points when the student ticks %s",
        (_name, ticked, points) => {
            expect(scoreQuestion(TWO_CORRECT, ticked)).toBe(points);
        },
    );
});

describe("computeScore", () => {
    it("should give the maximum score when every answer is right", () => {
        const questions = [TWO_CORRECT, ONE_CORRECT];
        const score = computeScore(questions, [
            { questionId: 1, choiceIds: [1, 2] },
            { questionId: 2, choiceIds: [5] },
        ]);

        expect(score).toBe(questions.length); // 1 point per question
    });

    it("should add the points of each question", () => {
        // 0.5 + 1 = 1.5 points
        const score = computeScore(
            [TWO_CORRECT, ONE_CORRECT],
            [
                { questionId: 1, choiceIds: [1] },
                { questionId: 2, choiceIds: [5] },
            ],
        );

        expect(score).toBe(1.5);
    });

    it("should give 0 to a question the student did not answer", () => {
        // only question 2 is answered: 1 point
        const score = computeScore(
            [TWO_CORRECT, ONE_CORRECT],
            [{ questionId: 2, choiceIds: [5] }],
        );

        expect(score).toBe(1);
    });

    it("should round the score to 2 decimals", () => {
        // 3 correct choices, the student ticks 1: 1/3 point = 0.333... -> 0.33
        const THREE_CORRECT: ExamQuestion = {
            questionId: 3,
            prompt: "Which are databases?",
            choices: [
                { choiceId: 7, label: "MySQL", isCorrect: true },
                { choiceId: 8, label: "PostgreSQL", isCorrect: true },
                { choiceId: 9, label: "SQLite", isCorrect: true },
                { choiceId: 10, label: "PHP", isCorrect: false },
            ],
        };
        const score = computeScore(
            [THREE_CORRECT],
            [{ questionId: 3, choiceIds: [7] }],
        );

        expect(score).toBe(0.33);
    });

    it("should give 0 when the exam has no question", () => {
        expect(computeScore([], [])).toBe(0);
    });
});

describe("findAnswerProblems", () => {
    const QUESTIONS = [TWO_CORRECT, ONE_CORRECT];

    it("should find no problem when every id belongs to the exam", () => {
        expect(
            findAnswerProblems(QUESTIONS, [
                { questionId: 1, choiceIds: [1, 3] },
                { questionId: 2, choiceIds: [] },
            ]),
        ).toEqual([]);
    });

    it("should report a question that is not in the exam", () => {
        expect(
            findAnswerProblems(QUESTIONS, [{ questionId: 99, choiceIds: [1] }]),
        ).toEqual([{ questionId: 99, reason: "question not in this exam" }]);
    });

    it("should report a choice that belongs to another question", () => {
        // choice 5 belongs to question 2, not question 1
        expect(
            findAnswerProblems(QUESTIONS, [{ questionId: 1, choiceIds: [5] }]),
        ).toEqual([
            {
                questionId: 1,
                choiceId: 5,
                reason: "choice not in this question",
            },
        ]);
    });

    it("should report a question answered twice", () => {
        expect(
            findAnswerProblems(QUESTIONS, [
                { questionId: 2, choiceIds: [5] },
                { questionId: 2, choiceIds: [6] },
            ]),
        ).toEqual([{ questionId: 2, reason: "question answered twice" }]);
    });
});
