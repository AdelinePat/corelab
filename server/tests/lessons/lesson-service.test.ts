import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import type { Pool, PoolConnection } from "mysql2/promise";
import type { Db } from "mongodb";
import {
    createLesson,
    updateLessonMetadata,
    updateLessonContent,
    getLesson,
    studentGetLesson,
} from "../../src/lessons/lesson-service";
import {
    saveNewLesson,
    updateLessonInDb,
    findLessonById,
    findLessonAvailableToStudent,
} from "../../src/lessons/lesson-repository";
import {
    saveNewLessonContent,
    deleteLessonContent,
    replaceLessonContent,
    findLessonContentByLessonId,
    LESSON_CONTENT_SCHEMA_VERSION,
} from "../../src/lessons/lesson-content-repository";
import {
    FailToCreateLessonDocument,
    LessonNotFoundError,
    InvalidLessonContentError,
} from "../../src/lessons/lesson-error";
import { CourseNotFoundError } from "../../src/courses/course-error";
import type { NewLesson, Lesson } from "../../src/lessons/lesson-types";
import type { LessonContent } from "../../src/lessons/lessons-content/lesson-content-types";
import {
    LessonBlockType,
    LessonInlineType,
} from "../../src/lessons/lessons-content/lesson-content-enum";
import {
    EmptyLessonContentError,
    LessonContentConflictError,
    UnsupportedLessonSchemaVersionError,
} from "../../src/lessons/lessons-content/lesson-content-error";
import { FailToUpdateLessonDocument, AlreadyExistsLessonError } from "../../src/lessons/lesson-error";
import { isLessonUnlockedForStudent } from "../../src/lessons/lesson-unlock";

vi.mock("../../src/lessons/lesson-repository", () => ({
    saveNewLesson: vi.fn(),
    updateLessonInDb: vi.fn(),
    findLessonById: vi.fn(),
    findLessonAvailableToStudent: vi.fn(),
}));

// the lock rule has its own tests (lesson-unlock.test.ts): here it is a fake
vi.mock("../../src/lessons/lesson-unlock", () => ({
    isLessonUnlockedForStudent: vi.fn(),
}));

// ../../src/lessons/lesson-content-repository
vi.mock(
    "../../src/lessons/lesson-content-repository",
    async (importOriginal) => {
        const actual =
            await importOriginal<
                typeof import("../../src/lessons/lesson-content-repository")
            >();

        return {
            saveNewLessonContent: vi.fn(),
            deleteLessonContent: vi.fn(),
            replaceLessonContent: vi.fn(),
            findLessonContentByLessonId: vi.fn(),
            LESSON_CONTENT_SCHEMA_VERSION: actual.LESSON_CONTENT_SCHEMA_VERSION, // the real value
        };
    },
);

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

function paragraphOf(...children: unknown[]) {
    return {
        type: "PARAGRAPH",
        content: { children },
    };
}
function text(value: string) {
    return { type: "TEXT", text: value };
}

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
    vi.mocked(findLessonById).mockResolvedValue({
        id: 1,
        courseId: 1,
        title: "Lesson",
        position: 1,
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
    
    describe.each([
        [
            "CourseNotFoundError",
            () => new CourseNotFoundError(lesson.courseId),
            CourseNotFoundError,
        ],
        [
            "AlreadyExistsLessonError",
            () => new AlreadyExistsLessonError(lesson),
            AlreadyExistsLessonError,
        ],
    ])("when the sql insert fails with %s", (_name, makeError, ErrorClass) => {
        beforeEach(() => {
            vi.mocked(saveNewLesson).mockRejectedValue(makeError());
        });

        // your two existing tests, with ErrorClass instead of CourseNotFoundError
        it("should propagate the error without touching mongo", async () => {
            await expect(
                createLesson(pool, db, lesson, content),
            ).rejects.toBeInstanceOf(ErrorClass);
            expect(saveNewLessonContent).not.toHaveBeenCalled();
            expect(conn.commit).not.toHaveBeenCalled();
        });
        // ...rollback/release test unchanged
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
        const result = await updateLessonMetadata(pool, updatedLesson);

        // Assert
        expect(updateLessonInDb).toHaveBeenCalledOnce();
        expect(updateLessonInDb).toHaveBeenCalledWith(pool, updatedLesson);
        expect(result).toEqual(updatedLesson);
    });

    it("should throw LessonNotFoundError when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(updateLessonInDb).mockResolvedValue(null);

        // Act & Assert
        await expect(
            updateLessonMetadata(pool, updatedLesson),
        ).rejects.toBeInstanceOf(LessonNotFoundError);
    });

    it("should propagate unexpected repository errors", async () => {
        // Arrange
        const repositoryError = new Error("Database connection failed");
        vi.mocked(updateLessonInDb).mockRejectedValue(repositoryError);

        // Act & Assert
        await expect(updateLessonMetadata(pool, updatedLesson)).rejects.toBe(
            repositoryError,
        );
    });
});

describe("updateLessonContent", () => {
    const body = (blocks: unknown, overrides: object = {}) => ({
        schemaVersion: LESSON_CONTENT_SCHEMA_VERSION,
        updatedAt: null,
        blocks,
        ...overrides,
    });

    // what the repository gives back after a successful save
    const savedDocument = {
        schemaVersion: LESSON_CONTENT_SCHEMA_VERSION,
        updatedAt: new Date("2026-01-01T10:00:00.000Z"),
        blocks: [paragraphOf(text("Saved"))],
    };

    beforeEach(() => {
        vi.mocked(replaceLessonContent).mockResolvedValue(
            savedDocument as never,
        );
    });

    it("should throw LessonNotFoundError and save nothing when the lesson does not exist", async () => {
        vi.mocked(findLessonById).mockResolvedValue(null);

        await expect(
            updateLessonContent(pool, db, 1, body([paragraphOf(text("Hi"))])),
        ).rejects.toThrow(LessonNotFoundError);
        expect(replaceLessonContent).not.toHaveBeenCalled();
    });

    it("should reject a schemaVersion that is not the current one, before looking at the blocks", async () => {
        // the blocks are garbage on purpose: the version error must come first
        const wrongVersion = body([{ whatever: true }], {
            schemaVersion: LESSON_CONTENT_SCHEMA_VERSION + 1,
        });

        await expect(
            updateLessonContent(pool, db, 1, wrongVersion),
        ).rejects.toThrow(UnsupportedLessonSchemaVersionError);
        expect(replaceLessonContent).not.toHaveBeenCalled();
    });

    it("should report a missing lesson before an unsupported version", async () => {
        vi.mocked(findLessonById).mockResolvedValue(null);

        await expect(
            updateLessonContent(pool, db, 1, body([], { schemaVersion: 999 })),
        ).rejects.toThrow(LessonNotFoundError);
    });

    it("should reject a malformed payload before saving", async () => {
        const badHeading = [
            { type: "HEADING", content: { level: 9, children: [text("x")] } },
        ];

        await expect(
            updateLessonContent(pool, db, 1, body(badHeading)),
        ).rejects.toThrow(InvalidLessonContentError);
        expect(replaceLessonContent).not.toHaveBeenCalled();
    });

    it("should reject an unsafe URL (caught by the strict pass after normalizing)", async () => {
        const unsafe = [
            paragraphOf({
                type: "LINK",
                href: "javascript:alert(1)",
                children: [text("x")],
            }),
        ];

        await expect(
            updateLessonContent(pool, db, 1, body(unsafe)),
        ).rejects.toThrow(InvalidLessonContentError);
        expect(replaceLessonContent).not.toHaveBeenCalled();
    });

    it.each([
        ["an empty array", []],
        ["only empty paragraphs", [paragraphOf(), paragraphOf(text("   "))]],
    ])("should throw EmptyLessonContentError for %s", async (_name, blocks) => {
        await expect(
            updateLessonContent(pool, db, 1, body(blocks)),
        ).rejects.toThrow(EmptyLessonContentError);
        expect(replaceLessonContent).not.toHaveBeenCalled();
    });

    it("should save the normalized blocks and return the document given back by the repository", async () => {
        const input = [
            paragraphOf(), // dropped
            paragraphOf(text("  Hello   world  ")), // trimmed and collapsed
        ];
        const normalized = [paragraphOf(text("Hello world"))];

        const result = await updateLessonContent(pool, db, 1, body(input));

        expect(replaceLessonContent).toHaveBeenCalledWith(
            db,
            1,
            normalized,
            null,
        );
        expect(result).toEqual(savedDocument); // the server's version and timestamp, not the client's
    });

    it("should give the repository the updatedAt the client loaded, as a Date", async () => {
        const loadedAt = "2026-01-01T09:00:00.000Z";

        await updateLessonContent(
            pool,
            db,
            1,
            body([paragraphOf(text("Hi"))], { updatedAt: loadedAt }),
        );

        expect(replaceLessonContent).toHaveBeenCalledWith(
            db,
            1,
            [paragraphOf(text("Hi"))],
            new Date(loadedAt),
        );
    });

    it("should let a conflict through as is, not as a storage failure", async () => {
        const conflict = new LessonContentConflictError();
        vi.mocked(replaceLessonContent).mockRejectedValue(conflict);

        await expect(
            updateLessonContent(pool, db, 1, body([paragraphOf(text("Hi"))])),
        ).rejects.toBe(conflict);
    });

    it("should wrap a Mongo failure in FailToUpdateLessonDocument, keeping the cause", async () => {
        const mongoError = new Error("mongo down");
        vi.mocked(replaceLessonContent).mockRejectedValue(mongoError);

        const promise = updateLessonContent(
            pool,
            db,
            1,
            body([paragraphOf(text("Hi"))]),
        );

        await expect(promise).rejects.toThrow(FailToUpdateLessonDocument);
        await expect(promise).rejects.toMatchObject({ cause: mongoError });
    });

    it.each([
        ["a string wrapped by Fastify", ["hello"]],
        ["null wrapped by Fastify", [null]],
    ])("should reject %s", async (_name, blocks) => {
        await expect(
            updateLessonContent(pool, db, 1, body(blocks)),
        ).rejects.toThrow(InvalidLessonContentError);
        expect(replaceLessonContent).not.toHaveBeenCalled();
    });
});

describe("getLesson", () => {
    const lessonRow = { id: 1, courseId: 3, title: "Intro", position: 1 };

    it("should throw LessonNotFoundError and not read Mongo when the lesson does not exist", async () => {
        vi.mocked(findLessonById).mockResolvedValue(null);

        await expect(getLesson(pool, db, 1)).rejects.toThrow(
            LessonNotFoundError,
        );
        expect(findLessonContentByLessonId).not.toHaveBeenCalled();
    });

    it("should return the metadata and the stored content document", async () => {
        const blocks = [paragraphOf(text("Hello"))];
        const updatedAt = new Date("2026-01-01T10:00:00.000Z");
        vi.mocked(findLessonById).mockResolvedValue(lessonRow);
        vi.mocked(findLessonContentByLessonId).mockResolvedValue({
            lessonId: 1,
            schemaVersion: 1,
            updatedAt,
            blocks,
        } as never);

        await expect(getLesson(pool, db, 1)).resolves.toEqual({
            metadata: { ...lessonRow, availableFrom: null },
            content: { schemaVersion: 1, updatedAt, blocks },
        });
    });

    it("should not leak the lessonId of the stored document into the content", async () => {
        vi.mocked(findLessonById).mockResolvedValue(lessonRow);
        vi.mocked(findLessonContentByLessonId).mockResolvedValue({
            lessonId: 1,
            schemaVersion: 1,
            updatedAt: new Date(),
            blocks: [],
        } as never);

        const result = await getLesson(pool, db, 1);

        expect(result.content).not.toHaveProperty("lessonId");
    });

    it("should return an empty content with a null updatedAt when the lesson has no document yet", async () => {
        vi.mocked(findLessonById).mockResolvedValue(lessonRow);
        vi.mocked(findLessonContentByLessonId).mockResolvedValue(null);

        await expect(getLesson(pool, db, 1)).resolves.toEqual({
            metadata: { ...lessonRow, availableFrom: null },
            content: { schemaVersion: 1, updatedAt: null, blocks: [] },
        });
    });
});

describe("studentGetLesson", () => {
    const userId = 7;
    const courseId = 3;
    const lessonId = 1;
    const NOW = new Date("2026-06-01T12:00:00.000Z");
    const releasedAt = new Date("2026-05-01T12:00:00.000Z");

    const metadata = {
        id: lessonId,
        courseId,
        title: "Intro",
        position: 1,
        availableFrom: releasedAt,
    };

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
        // by default the lesson is unlocked: the RAM-77 tests below change it
        vi.mocked(isLessonUnlockedForStudent).mockResolvedValue(true);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("should throw LessonNotFoundError and not read Mongo when the student has no access", async () => {
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(null);

        await expect(
            studentGetLesson(pool, db, userId, courseId, lessonId),
        ).rejects.toThrow(LessonNotFoundError);
        expect(findLessonContentByLessonId).not.toHaveBeenCalled();
    });

    it("should ask the repository with the user, the course, the lesson and the current time", async () => {
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(null);

        await expect(
            studentGetLesson(pool, db, userId, courseId, lessonId),
        ).rejects.toThrow();

        expect(findLessonAvailableToStudent).toHaveBeenCalledWith(
            pool,
            userId,
            courseId,
            lessonId,
            NOW,
        );
    });

    it("should return the metadata with its real release date and the stored content", async () => {
        const blocks = [paragraphOf(text("Hello"))];
        const updatedAt = new Date("2026-01-01T10:00:00.000Z");
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(metadata);
        vi.mocked(findLessonContentByLessonId).mockResolvedValue({
            lessonId,
            schemaVersion: 1,
            updatedAt,
            blocks,
        } as never);

        await expect(
            studentGetLesson(pool, db, userId, courseId, lessonId),
        ).resolves.toEqual({
            metadata,
            content: { schemaVersion: 1, updatedAt, blocks },
        });
    });

    it("should return an empty content with a null updatedAt when the lesson has no document yet", async () => {
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(metadata);
        vi.mocked(findLessonContentByLessonId).mockResolvedValue(null);

        await expect(
            studentGetLesson(pool, db, userId, courseId, lessonId),
        ).resolves.toEqual({
            metadata,
            content: {
                schemaVersion: LESSON_CONTENT_SCHEMA_VERSION,
                updatedAt: null,
                blocks: [],
            },
        });
    });

    it("should never look the lesson up through the admin query", async () => {
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(metadata);
        vi.mocked(findLessonContentByLessonId).mockResolvedValue(null);

        await studentGetLesson(pool, db, userId, courseId, lessonId);

        // findLessonById has no access check: using it here would let any student read any lesson
        expect(findLessonById).not.toHaveBeenCalled();
    });

    // ---------- RAM-77: locked until the previous exam is passed ----------

    it("should throw LessonNotFoundError and not read Mongo when the previous exam is not passed", async () => {
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(metadata);
        vi.mocked(isLessonUnlockedForStudent).mockResolvedValue(false);

        await expect(
            studentGetLesson(pool, db, userId, courseId, lessonId),
        ).rejects.toThrow(LessonNotFoundError);
        expect(findLessonContentByLessonId).not.toHaveBeenCalled();
    });

    it("should check the lock with the student id and the lesson found", async () => {
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(metadata);
        vi.mocked(findLessonContentByLessonId).mockResolvedValue(null);

        await studentGetLesson(pool, db, userId, courseId, lessonId);

        expect(isLessonUnlockedForStudent).toHaveBeenCalledWith(
            pool,
            userId,
            metadata,
        );
    });

    it("should not check the lock when the student has no access at all", async () => {
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(null);

        await expect(
            studentGetLesson(pool, db, userId, courseId, lessonId),
        ).rejects.toThrow(LessonNotFoundError);
        expect(isLessonUnlockedForStudent).not.toHaveBeenCalled();
    });
});
