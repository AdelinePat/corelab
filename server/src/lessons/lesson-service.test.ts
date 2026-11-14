import { describe, it, expect, beforeEach, vi } from "vitest";
import type { Pool, PoolConnection } from "mysql2/promise";
import type { Db } from "mongodb";
import { createLesson, updateLesson } from "./lesson-service";
import { saveNewLesson, updateLessonInDb } from "./lesson-repository";
import {
    saveNewLessonContent,
    deleteLessonContent,
} from "./lesson-content-repository";
import {
    FailToCreateLessonDocument,
    LessonNotFoundError,
} from "./lesson-error";
import { CourseNotFoundError } from "../courses/course-error";
import type { NewLesson, Lesson } from "./lesson-types";
import type { LessonContent } from "./lessons-content/lesson-content-types";
import {
    LessonBlockType,
    LessonInlineType,
} from "./lessons-content/lesson-content-enum";

vi.mock("./lesson-repository", () => ({
    saveNewLesson: vi.fn(),
    updateLessonInDb: vi.fn(),
}));

vi.mock("./lesson-content-repository", () => ({
    saveNewLessonContent: vi.fn(),
    deleteLessonContent: vi.fn(),
}));

const db = {} as Db;

const conn = {
    beginTransaction: vi.fn(),
    commit: vi.fn(),
    rollback: vi.fn(),
    release: vi.fn(),
};

const pool = {
    getConnection: vi.fn(),
} as unknown as Pool;

const lesson: NewLesson = {
    courseId: 1,
    title: "Intro to TypeScript",
    position: 1,
};

const content: LessonContent = [
    {
        type: LessonBlockType.Heading,
        content: {
            level: 1,
            children: [{ type: LessonInlineType.Text, text: "Intro" }],
        },
    },
    {
        type: LessonBlockType.Paragraph,
        content: {
            children: [{ type: LessonInlineType.Text, text: "Hello" }],
        },
    },
];

const lessonId = 42;

beforeEach(() => {
    vi.clearAllMocks();

    // happy path by default, each test overrides what it needs
    vi.mocked(pool.getConnection).mockResolvedValue(
        conn as unknown as PoolConnection,
    );
    conn.beginTransaction.mockResolvedValue(undefined);
    conn.commit.mockResolvedValue(undefined);
    conn.rollback.mockResolvedValue(undefined);
    vi.mocked(saveNewLesson).mockResolvedValue(lessonId);
    vi.mocked(saveNewLessonContent).mockResolvedValue();
    vi.mocked(deleteLessonContent).mockResolvedValue();
    vi.mocked(updateLessonInDb).mockResolvedValue({
        id: lessonId,
        ...lesson,
    });

    // the service logs when a rollback fails: keep the test output clean
    vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("createLesson", () => {
    it("should create the lesson in sql and its content in mongo, then commit", async () => {
        // Act
        const result = await createLesson(pool, db, lesson, content);

        // Assert
        expect(result).toEqual({ id: lessonId, ...lesson });
        expect(conn.beginTransaction).toHaveBeenCalledOnce();
        expect(saveNewLesson).toHaveBeenCalledWith(conn, lesson);
        expect(saveNewLessonContent).toHaveBeenCalledWith(
            db,
            lessonId,
            content,
        );
        expect(conn.commit).toHaveBeenCalledOnce();
        expect(conn.rollback).not.toHaveBeenCalled();
        expect(deleteLessonContent).not.toHaveBeenCalled();
        expect(conn.release).toHaveBeenCalledOnce();
    });

    it("should only commit after the mongo content has been saved", async () => {
        // Act
        await createLesson(pool, db, lesson, content);

        // Assert
        const mongoOrder =
            vi.mocked(saveNewLessonContent).mock.invocationCallOrder[0];
        const commitOrder = conn.commit.mock.invocationCallOrder[0];
        expect(mongoOrder).toBeLessThan(commitOrder);
    });

    describe("when the sql insert fails", () => {
        beforeEach(() => {
            vi.mocked(saveNewLesson).mockRejectedValue(
                new CourseNotFoundError(lesson.courseId),
            );
        });

        it("should propagate the error without touching mongo", async () => {
            // Act & Assert
            await expect(
                createLesson(pool, db, lesson, content),
            ).rejects.toBeInstanceOf(CourseNotFoundError);
            expect(saveNewLessonContent).not.toHaveBeenCalled();
            expect(deleteLessonContent).not.toHaveBeenCalled();
            expect(conn.commit).not.toHaveBeenCalled();
        });

        it("should roll back the transaction and release the connection", async () => {
            // Act
            await expect(
                createLesson(pool, db, lesson, content),
            ).rejects.toThrow();

            // Assert
            expect(conn.rollback).toHaveBeenCalledOnce();
            expect(conn.release).toHaveBeenCalledOnce();
        });
    });

    describe("when the mongo insert fails", () => {
        const mongoError = new Error("mongo is down");

        beforeEach(() => {
            vi.mocked(saveNewLessonContent).mockRejectedValue(mongoError);
        });

        it("should throw FailToCreateLessonDocument with the original error as cause", async () => {
            // Act & Assert
            await expect(
                createLesson(pool, db, lesson, content),
            ).rejects.toBeInstanceOf(FailToCreateLessonDocument);
            await expect(
                createLesson(pool, db, lesson, content),
            ).rejects.toMatchObject({ cause: mongoError });
        });

        it("should roll back the sql insert instead of committing it", async () => {
            // Act
            await expect(
                createLesson(pool, db, lesson, content),
            ).rejects.toThrow();

            // Assert
            expect(conn.commit).not.toHaveBeenCalled();
            expect(conn.rollback).toHaveBeenCalledOnce();
            expect(conn.release).toHaveBeenCalledOnce();
        });

        it("should not try to delete mongo content, nothing was written", async () => {
            // Act
            await expect(
                createLesson(pool, db, lesson, content),
            ).rejects.toThrow();

            // Assert
            expect(deleteLessonContent).not.toHaveBeenCalled();
        });
    });

    describe("when the sql commit fails", () => {
        const commitError = new Error("commit failed");

        beforeEach(() => {
            conn.commit.mockRejectedValue(commitError);
        });

        it("should delete the mongo content and propagate the commit error", async () => {
            // Act & Assert
            await expect(createLesson(pool, db, lesson, content)).rejects.toBe(
                commitError,
            );
            expect(deleteLessonContent).toHaveBeenCalledWith(db, lessonId);
        });

        it("should roll back and release the connection", async () => {
            // Act
            await expect(
                createLesson(pool, db, lesson, content),
            ).rejects.toThrow();

            // Assert
            expect(conn.rollback).toHaveBeenCalledOnce();
            expect(conn.release).toHaveBeenCalledOnce();
        });

        it("should still propagate the commit error when the mongo cleanup fails too", async () => {
            // Arrange
            vi.mocked(deleteLessonContent).mockRejectedValue(
                new Error("cleanup failed"),
            );

            // Act & Assert
            await expect(createLesson(pool, db, lesson, content)).rejects.toBe(
                commitError,
            );
            expect(conn.release).toHaveBeenCalledOnce();
        });
    });

    it("should still propagate the original error when the rollback fails", async () => {
        // Arrange
        const mongoError = new Error("mongo is down");
        vi.mocked(saveNewLessonContent).mockRejectedValue(mongoError);
        conn.rollback.mockRejectedValue(new Error("rollback failed"));

        // Act & Assert
        await expect(
            createLesson(pool, db, lesson, content),
        ).rejects.toBeInstanceOf(FailToCreateLessonDocument);
        expect(conn.release).toHaveBeenCalledOnce();
    });

    it("should release the connection when the transaction cannot start", async () => {
        // Arrange
        const beginError = new Error("cannot begin");
        conn.beginTransaction.mockRejectedValue(beginError);

        // Act & Assert
        await expect(createLesson(pool, db, lesson, content)).rejects.toBe(
            beginError,
        );
        expect(saveNewLesson).not.toHaveBeenCalled();
        expect(conn.release).toHaveBeenCalledOnce();
    });
});

describe("updateLesson", () => {
    const updatedLesson: Lesson = {
        id: lessonId,
        courseId: 2,
        title: "Updated lesson title",
        position: 3,
    };

    it("should update the lesson and return the updated lesson", async () => {
        // Arrange
        vi.mocked(updateLessonInDb).mockResolvedValue(updatedLesson);

        // Act
        const result = await updateLesson(pool, updatedLesson);

        // Assert
        expect(updateLessonInDb).toHaveBeenCalledOnce();
        expect(updateLessonInDb).toHaveBeenCalledWith(pool, updatedLesson);
        expect(result).toEqual(updatedLesson);
    });

    it("should throw LessonNotFoundError when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(updateLessonInDb).mockResolvedValue(null);

        // Act & Assert
        await expect(updateLesson(pool, updatedLesson)).rejects.toBeInstanceOf(
            LessonNotFoundError,
        );
    });

    it("should propagate unexpected repository errors", async () => {
        // Arrange
        const repositoryError = new Error("Database connection failed");
        vi.mocked(updateLessonInDb).mockRejectedValue(repositoryError);

        // Act & Assert
        await expect(updateLesson(pool, updatedLesson)).rejects.toBe(
            repositoryError,
        );
    });
});
