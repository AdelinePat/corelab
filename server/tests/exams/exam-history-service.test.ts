import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool, RowDataPacket } from "mysql2/promise";
import {
    getExamAttemptDetail,
    getMyExamHistory,
    getStudentExamHistory,
} from "../../src/exams/exam-history-service";
import {
    findAttemptChoiceIds,
    findExamAttemptLines,
    findExamAttemptRow,
} from "../../src/exams/exam-history-repository";
import { findQuestionsByExamId } from "../../src/exams/exam-repository";
import { findUserById } from "../../src/users/user-repository";
import { ExamAttemptNotFoundError } from "../../src/exams/exam-history-error";
import { UsersDoesNotExistError } from "../../src/users/user-error";
import { Role } from "../../src/users/user-types";
import type { ExamAttemptLine } from "../../src/exams/exam-history-types";

vi.mock("../../src/exams/exam-history-repository", () => ({
    findExamAttemptLines: vi.fn(),
    findExamAttemptRow: vi.fn(),
    findAttemptChoiceIds: vi.fn(),
}));
vi.mock("../../src/exams/exam-repository", () => ({
    findQuestionsByExamId: vi.fn(),
}));
vi.mock("../../src/users/user-repository", () => ({
    findUserById: vi.fn(),
}));

const pool = {} as Pool;
const NO_FILTER = { courseId: null, lessonId: null };
const SUBMITTED_AT = new Date("2030-01-05T10:00:00Z");

const LINE: ExamAttemptLine = {
    course: { id: 3, title: "PHP basics" },
    lesson: { id: 10, title: "Variables", position: 2 },
    attempt: {
        id: 99,
        examId: 5,
        examVersion: 1,
        userId: 7,
        score: 1,
        maxScore: 2,
        passed: false,
        submittedAt: SUBMITTED_AT,
    },
};

// a row of findExamAttemptRow (the SQL columns)
const ATTEMPT_ROW = {
    attempt_id: 99,
    user_id: 7,
    score: "1.0",
    passed: 0,
    submitted_at: SUBMITTED_AT,
    exam_id: 5,
    exam_version: 2,
    exam_title: "Variables - MCQ",
    pass_threshold: 2,
    max_score: 2,
    lesson_id: 10,
    lesson_title: "Variables",
    lesson_position: 2,
    course_id: 3,
    course_title: "PHP basics",
} as unknown as RowDataPacket;

const QUESTIONS = [
    {
        questionId: 1,
        prompt: "Which character starts a variable?",
        choices: [
            { choiceId: 10, label: "$", isCorrect: true },
            { choiceId: 11, label: "@", isCorrect: false },
        ],
    },
];

beforeEach(() => {
    vi.resetAllMocks();
});

describe("getMyExamHistory", () => {
    it("should return the attempts of the student grouped by course and lesson", async () => {
        // Arrange
        vi.mocked(findExamAttemptLines).mockResolvedValue([LINE]);

        // Act
        const history = await getMyExamHistory(pool, 7, NO_FILTER);

        // Assert
        expect(findExamAttemptLines).toHaveBeenCalledWith(pool, 7, NO_FILTER);
        expect(history).toEqual({
            userId: 7,
            courses: [
                {
                    id: 3,
                    title: "PHP basics",
                    lessons: [{ id: 10, title: "Variables", position: 2, attempts: [LINE.attempt] }],
                },
            ],
        });
    });

    it("should pass the filters to the repository", async () => {
        // Arrange
        vi.mocked(findExamAttemptLines).mockResolvedValue([]);

        // Act
        await getMyExamHistory(pool, 7, { courseId: 3, lessonId: 10 });

        // Assert
        expect(findExamAttemptLines).toHaveBeenCalledWith(pool, 7, { courseId: 3, lessonId: 10 });
    });

    it("should give no course when the student has no attempt", async () => {
        // Arrange
        vi.mocked(findExamAttemptLines).mockResolvedValue([]);

        // Act & Assert
        await expect(getMyExamHistory(pool, 7, NO_FILTER)).resolves.toEqual({ userId: 7, courses: [] });
    });
});

describe("getStudentExamHistory", () => {
    it("should return the history of a student", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue({ id: 7, role: Role.Student } as never);
        vi.mocked(findExamAttemptLines).mockResolvedValue([LINE]);

        // Act
        const history = await getStudentExamHistory(pool, 7, NO_FILTER);

        // Assert
        expect(history.courses).toHaveLength(1);
    });

    it.each([
        ["the user does not exist", null],
        ["the user is an admin", { id: 7, role: Role.Admin }],
    ])("should throw UsersDoesNotExistError when %s", async (_case, user) => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(user as never);

        // Act & Assert
        await expect(getStudentExamHistory(pool, 7, NO_FILTER)).rejects.toBeInstanceOf(
            UsersDoesNotExistError,
        );
        expect(findExamAttemptLines).not.toHaveBeenCalled();
    });
});

describe("getExamAttemptDetail", () => {
    it("should return the questions of the version taken, with what was ticked", async () => {
        // Arrange
        vi.mocked(findExamAttemptRow).mockResolvedValue(ATTEMPT_ROW);
        vi.mocked(findQuestionsByExamId).mockResolvedValue(QUESTIONS);
        vi.mocked(findAttemptChoiceIds).mockResolvedValue(new Set([11]));

        // Act
        const detail = await getExamAttemptDetail(pool, 99);

        // Assert
        expect(findQuestionsByExamId).toHaveBeenCalledWith(pool, 5); // the exam of the attempt
        expect(detail).toEqual({
            attempt: {
                id: 99,
                examId: 5,
                examVersion: 2,
                userId: 7,
                score: 1,
                maxScore: 2,
                passed: false,
                submittedAt: SUBMITTED_AT,
            },
            course: { id: 3, title: "PHP basics" },
            lesson: { id: 10, title: "Variables" },
            exam: { examId: 5, title: "Variables - MCQ", version: 2, passThreshold: 2 },
            answersRecorded: true,
            questions: [
                {
                    questionId: 1,
                    prompt: "Which character starts a variable?",
                    choices: [
                        { choiceId: 10, label: "$", isCorrect: true, selected: false },
                        { choiceId: 11, label: "@", isCorrect: false, selected: true },
                    ],
                },
            ],
        });
    });

    it("should say the answers are not recorded when nothing was saved for the attempt", async () => {
        // Arrange
        vi.mocked(findExamAttemptRow).mockResolvedValue(ATTEMPT_ROW);
        vi.mocked(findQuestionsByExamId).mockResolvedValue(QUESTIONS);
        vi.mocked(findAttemptChoiceIds).mockResolvedValue(new Set());

        // Act
        const detail = await getExamAttemptDetail(pool, 99);

        // Assert
        expect(detail.answersRecorded).toBe(false);
        expect(detail.questions[0].choices.every((choice) => !choice.selected)).toBe(true);
    });

    it("should throw ExamAttemptNotFoundError when the attempt does not exist", async () => {
        // Arrange
        vi.mocked(findExamAttemptRow).mockResolvedValue(null);

        // Act & Assert
        await expect(getExamAttemptDetail(pool, 99)).rejects.toBeInstanceOf(ExamAttemptNotFoundError);
        expect(findQuestionsByExamId).not.toHaveBeenCalled();
    });
});
