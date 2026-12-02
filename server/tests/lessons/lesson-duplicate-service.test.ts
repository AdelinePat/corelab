import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import {
    duplicateLesson,
    toExamCopy,
} from "../../src/lessons/lesson-duplicate-service";
import {
    findLessonById,
    findLessonTitlesInCourse,
    findNextLessonPosition,
    saveNewLesson,
} from "../../src/lessons/lesson-repository";
import {
    deleteLessonContent,
    findLessonContentByLessonId,
    saveNewLessonContent,
} from "../../src/lessons/lesson-content-repository";
import { findCourseById } from "../../src/courses/course-repository";
import {
    findLatestExamByLessonId,
    findQuestionsByExamId,
    saveExamWithQuestions,
} from "../../src/exams/exam-repository";
import { LessonNotFoundError } from "../../src/lessons/lesson-error";
import { CourseNotFoundError } from "../../src/courses/course-error";
import type { ExamQuestion, ExamSummary } from "../../src/exams/exam-types";

vi.mock("../../src/lessons/lesson-repository", () => ({
    findLessonById: vi.fn(),
    findLessonTitlesInCourse: vi.fn(),
    findNextLessonPosition: vi.fn(),
    saveNewLesson: vi.fn(),
}));
vi.mock("../../src/lessons/lesson-content-repository", () => ({
    findLessonContentByLessonId: vi.fn(),
    saveNewLessonContent: vi.fn(),
    deleteLessonContent: vi.fn(),
}));
vi.mock("../../src/courses/course-repository", () => ({
    findCourseById: vi.fn(),
}));
vi.mock("../../src/exams/exam-repository", () => ({
    findLatestExamByLessonId: vi.fn(),
    findQuestionsByExamId: vi.fn(),
    saveExamWithQuestions: vi.fn(),
}));

const db = {} as Db;
const conn = {
    beginTransaction: vi.fn(),
    commit: vi.fn(),
    rollback: vi.fn(),
    release: vi.fn(),
};
const pool = { getConnection: vi.fn() } as unknown as Pool;

const SOURCE = { id: 10, courseId: 1, title: "Variables", position: 2 };
const COURSE = { id: 3, title: "Git", description: null };
const NEW_ID = 50;
const BLOCKS = [{ type: "PARAGRAPH", content: { children: [] } }];

const EXAM: ExamSummary = {
    examId: 7,
    lessonId: SOURCE.id,
    version: 3,
    title: "Variables MCQ",
    passThreshold: 2,
    maxScore: 2,
};
const QUESTIONS: ExamQuestion[] = [
    {
        questionId: 70,
        prompt: "Which keyword declares a variable?",
        choices: [
            { choiceId: 700, label: "let", isCorrect: true },
            { choiceId: 701, label: "if", isCorrect: false },
        ],
    },
];

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(pool.getConnection).mockResolvedValue(conn as never);
    conn.rollback.mockResolvedValue(undefined);
    vi.mocked(findLessonById).mockResolvedValue(SOURCE);
    vi.mocked(findCourseById).mockResolvedValue(COURSE as never);
    vi.mocked(findLessonTitlesInCourse).mockResolvedValue(["Variables"]);
    vi.mocked(findNextLessonPosition).mockResolvedValue(4);
    vi.mocked(saveNewLesson).mockResolvedValue(NEW_ID);
    vi.mocked(findLessonContentByLessonId).mockResolvedValue({
        lessonId: SOURCE.id,
        schemaVersion: 1,
        updatedAt: new Date(),
        blocks: BLOCKS as never,
    });
    vi.mocked(findLatestExamByLessonId).mockResolvedValue(EXAM);
    vi.mocked(findQuestionsByExamId).mockResolvedValue(QUESTIONS);
    vi.mocked(deleteLessonContent).mockResolvedValue(undefined);
});

describe("toExamCopy", () => {
    it("should keep the title, threshold, questions and choices, without any id of the source", () => {
        expect(toExamCopy(EXAM, QUESTIONS, NEW_ID)).toEqual({
            lessonId: NEW_ID,
            title: "Variables MCQ",
            passThreshold: 2,
            questions: [
                {
                    prompt: "Which keyword declares a variable?",
                    choices: [
                        { label: "let", isCorrect: true },
                        { label: "if", isCorrect: false },
                    ],
                },
            ],
        });
    });
});

describe("duplicateLesson", () => {
    it("should copy the lesson into its own course when no course is given", async () => {
        // Act
        const copy = await duplicateLesson(pool, db, SOURCE.id);

        // Assert
        expect(copy).toEqual({
            id: NEW_ID,
            courseId: SOURCE.courseId,
            title: "Variables (copy)",
            position: 4,
            examCopied: true,
        });
        expect(saveNewLesson).toHaveBeenCalledWith(conn, {
            courseId: SOURCE.courseId,
            title: "Variables (copy)",
            position: 4,
        });
        expect(conn.commit).toHaveBeenCalled();
        expect(conn.release).toHaveBeenCalled();
    });

    it("should copy the lesson into the chosen course", async () => {
        // Arrange
        vi.mocked(findLessonTitlesInCourse).mockResolvedValue([]);

        // Act
        const copy = await duplicateLesson(pool, db, SOURCE.id, COURSE.id);

        // Assert
        expect(findCourseById).toHaveBeenCalledWith(pool, COURSE.id);
        expect(findLessonTitlesInCourse).toHaveBeenCalledWith(conn, COURSE.id);
        expect(copy.courseId).toBe(COURSE.id);
        expect(copy.title).toBe("Variables (copy)");
    });

    it("should copy the content and the current MCQ version to the new lesson", async () => {
        // Act
        await duplicateLesson(pool, db, SOURCE.id);

        // Assert
        expect(saveNewLessonContent).toHaveBeenCalledWith(db, NEW_ID, BLOCKS);
        expect(findQuestionsByExamId).toHaveBeenCalledWith(conn, EXAM.examId);
        expect(saveExamWithQuestions).toHaveBeenCalledWith(
            conn,
            toExamCopy(EXAM, QUESTIONS, NEW_ID),
        );
    });

    it("should say examCopied false and save no exam when the source has no MCQ", async () => {
        // Arrange
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(null);

        // Act
        const copy = await duplicateLesson(pool, db, SOURCE.id);

        // Assert
        expect(copy.examCopied).toBe(false);
        expect(saveExamWithQuestions).not.toHaveBeenCalled();
    });

    it("should throw LessonNotFoundError when the source lesson does not exist", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(null);

        // Act & Assert
        await expect(duplicateLesson(pool, db, 999)).rejects.toBeInstanceOf(
            LessonNotFoundError,
        );
        expect(pool.getConnection).not.toHaveBeenCalled();
    });

    it("should throw CourseNotFoundError when the target course does not exist", async () => {
        // Arrange
        vi.mocked(findCourseById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            duplicateLesson(pool, db, SOURCE.id, 999),
        ).rejects.toBeInstanceOf(CourseNotFoundError);
        expect(pool.getConnection).not.toHaveBeenCalled();
    });

    it("should roll back and keep no Mongo content when the exam copy fails", async () => {
        // Arrange
        const failure = new Error("insert failed");
        vi.mocked(saveExamWithQuestions).mockRejectedValue(failure);

        // Act & Assert
        await expect(duplicateLesson(pool, db, SOURCE.id)).rejects.toBe(failure);
        expect(conn.rollback).toHaveBeenCalled();
        expect(conn.commit).not.toHaveBeenCalled();
        expect(saveNewLessonContent).not.toHaveBeenCalled();
        expect(conn.release).toHaveBeenCalled();
    });

    it("should delete the copied Mongo content when the SQL commit fails", async () => {
        // Arrange
        const failure = new Error("commit failed");
        conn.commit.mockRejectedValue(failure);

        // Act & Assert
        await expect(duplicateLesson(pool, db, SOURCE.id)).rejects.toBe(failure);
        expect(conn.rollback).toHaveBeenCalled();
        expect(deleteLessonContent).toHaveBeenCalledWith(db, NEW_ID);
    });
});
