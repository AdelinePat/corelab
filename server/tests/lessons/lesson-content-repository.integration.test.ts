import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import type { Db, MongoClient } from "mongodb";
import { createMongoClient } from "../../src/databases/mongo-connection";
import { readMongoConfig } from "../../src/databases/mongo-config";
import {
    saveNewLessonContent,
    findLessonContentByLessonId,
    deleteLessonContent,
    lessonContents,
    replaceLessonContent,
} from "../../src/lessons/lesson-content-repository";
import { LessonContentAlreadyExistsError } from "../../src/lessons/lesson-error";
import type { LessonContent } from "../../src/lessons/lessons-content/lesson-content-types";
import {
    LessonBlockType,
    LessonInlineType,
} from "../../src/lessons/lessons-content/lesson-content-enum";
import { LessonContentConflictError } from "../../src/lessons/lessons-content/lesson-content-error";

const TEST_ID_START = 1_000_000;

let client: MongoClient;
let db: Db;
let nextTestId = TEST_ID_START;
let testLessonIds: number[] = [];

const BLOCKS: LessonContent = [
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

function newTestLessonId(): number {
    const id = nextTestId++;
    testLessonIds.push(id);
    return id;
}

async function cleanTestData(): Promise<void> {
    try {
        await lessonContents(db).deleteMany({
            lessonId: { $in: testLessonIds },
        });
    } catch (err) {
        console.error("Test cleanup failed, left in mongo:", testLessonIds);
        throw err;
    }
    testLessonIds = [];
}

beforeAll(async () => {
    const result = readMongoConfig(process.env);
    if (!result.ok) {
        throw new Error(
            `Cannot run integration tests: ${result.missing.join(", ")}`,
        );
    }
    client = createMongoClient(result.config);
    await client.connect();
    db = client.db(result.config.database);
});

afterEach(cleanTestData);

afterAll(async () => {
    await client.close(); // otherwise vitest hangs on open connections
});

describe("saveNewLessonContent", () => {
    it("should insert the content when the lesson has none yet", async () => {
        // Arrange
        const lessonId = newTestLessonId();

        // Act
        await saveNewLessonContent(db, lessonId, BLOCKS);

        // raw read, like your raw SELECT: does not depend on the find function
        const stored = await lessonContents(db).findOne(
            { lessonId },
            { projection: { _id: 0 } },
        );

        // Assert
        expect(stored).toEqual({
            lessonId,
            schemaVersion: 1,
            updatedAt: expect.any(Date),
            blocks: BLOCKS,
        });
    });

    it("should reject when content already exists for the same lessonId", async () => {
        // Arrange
        const lessonId = newTestLessonId();
        await lessonContents(db).insertOne({
            lessonId,
            schemaVersion: 1,
            updatedAt: new Date(),
            blocks: BLOCKS,
        });

        // Act & Assert
        await expect(
            saveNewLessonContent(db, lessonId, BLOCKS),
        ).rejects.toBeInstanceOf(LessonContentAlreadyExistsError);
    });
});

describe("findLessonContentByLessonId", () => {
    it("should return the content when it exists", async () => {
        // Arrange
        const lessonId = newTestLessonId();
        const date = new Date();
        await lessonContents(db).insertOne({
            lessonId,
            schemaVersion: 1,
            updatedAt: date,
            blocks: BLOCKS,
        });

        // Act
        const lesson = await findLessonContentByLessonId(db, lessonId);

        // Assert
        expect(lesson).toEqual({
            lessonId,
            schemaVersion: 1,
            updatedAt: date,
            blocks: BLOCKS,
        });
    });

    it("should return null when no content exists for the lessonId", async () => {
        // Arrange
        const lessonId = newTestLessonId();

        // Act
        const lesson = await findLessonContentByLessonId(db, lessonId);

        // Assert
        expect(lesson).toBeNull();
    });
    // TODO it('should only return the content of the requested lesson')
});

describe("deleteLessonContent", () => {
    it("should delete the content of the lesson", async () => {
        // Arrange
        const lessonId = newTestLessonId();
        await lessonContents(db).insertOne({
            lessonId,
            schemaVersion: 1,
            updatedAt: new Date(),
            blocks: BLOCKS,
        });

        // Act
        await deleteLessonContent(db, lessonId);

        // raw count: does not depend on the find function
        const remaining = await lessonContents(db).countDocuments({ lessonId });

        // Assert
        expect(remaining).toBe(0);
    });

    it("should not throw when no content exists for the lessonId", async () => {
        // Arrange
        const lessonId = newTestLessonId();

        // Act & Assert
        await expect(
            deleteLessonContent(db, lessonId),
        ).resolves.toBeUndefined();
    });

    it("should only delete the content of the requested lesson", async () => {
        // Arrange
        const deletedId = newTestLessonId();
        const keptId = newTestLessonId();
        await lessonContents(db).insertMany([
            {
                lessonId: deletedId,
                schemaVersion: 1,
                updatedAt: new Date(),
                blocks: BLOCKS,
            },
            {
                lessonId: keptId,
                schemaVersion: 1,
                updatedAt: new Date(),
                blocks: BLOCKS,
            },
        ]);

        // Act
        await deleteLessonContent(db, deletedId);

        // Assert
        expect(
            await lessonContents(db).countDocuments({ lessonId: deletedId }),
        ).toBe(0);
        expect(
            await lessonContents(db).countDocuments({ lessonId: keptId }),
        ).toBe(1);
    });
});
describe("replaceLessonContent", () => {
    const UPDATED_BLOCKS: LessonContent = [
        {
            type: LessonBlockType.Heading,
            content: {
                level: 1,
                children: [{ type: LessonInlineType.Text, text: "Updated intro" }],
            },
        },
        {
            type: LessonBlockType.Paragraph,
            content: {
                children: [{ type: LessonInlineType.Text, text: "Updated hello" }],
            },
        },
    ];

    const OLD_DATE = new Date("2020-01-01T00:00:00.000Z");

    async function insertDocument(lessonId: number, updatedAt: Date = OLD_DATE) {
        await lessonContents(db).insertOne({
            lessonId,
            schemaVersion: 1,
            updatedAt,
            blocks: BLOCKS,
        });
    }

    async function storedDocument(lessonId: number) {
        return lessonContents(db).findOne({ lessonId }, { projection: { _id: 0 } });
    }

    describe("when the client loaded an existing document", () => {
        it("should replace the content when the stored updatedAt is the one the client loaded", async () => {
            const lessonId = newTestLessonId();
            await insertDocument(lessonId);

            await replaceLessonContent(db, lessonId, UPDATED_BLOCKS, OLD_DATE);

            const stored = await storedDocument(lessonId);
            expect(stored).toEqual({
                lessonId,
                schemaVersion: 1,
                updatedAt: expect.any(Date),
                blocks: UPDATED_BLOCKS,
            });
            expect(stored!.updatedAt.getTime()).toBeGreaterThan(OLD_DATE.getTime());
        });

        it("should return the document it stored, with a fresh updatedAt", async () => {
            const lessonId = newTestLessonId();
            await insertDocument(lessonId);

            const returned = await replaceLessonContent(db, lessonId, UPDATED_BLOCKS, OLD_DATE);

            const stored = await lessonContents(db).findOne(
                { lessonId },
                { projection: { _id: 0, lessonId: 0 } },
            );
            expect(returned).toEqual(stored);
            expect(returned.updatedAt.getTime()).toBeGreaterThan(OLD_DATE.getTime());
        });

        it("should throw a conflict and leave the document untouched when the client's updatedAt is stale", async () => {
            const lessonId = newTestLessonId();
            await insertDocument(lessonId, new Date("2025-06-01T00:00:00.000Z"));

            await expect(
                replaceLessonContent(db, lessonId, UPDATED_BLOCKS, OLD_DATE),
            ).rejects.toBeInstanceOf(LessonContentConflictError);

            const stored = await storedDocument(lessonId);
            expect(stored?.blocks).toEqual(BLOCKS);
            expect(stored?.updatedAt).toEqual(new Date("2025-06-01T00:00:00.000Z"));
        });

        it("should throw a conflict and create nothing when the document no longer exists", async () => {
            const lessonId = newTestLessonId();

            await expect(
                replaceLessonContent(db, lessonId, UPDATED_BLOCKS, OLD_DATE),
            ).rejects.toBeInstanceOf(LessonContentConflictError);

            expect(await storedDocument(lessonId)).toBeNull();
        });

        it("should only replace the content of the requested lesson", async () => {
            const updatedId = newTestLessonId();
            const keptId = newTestLessonId();
            await insertDocument(updatedId);
            await insertDocument(keptId);

            await replaceLessonContent(db, updatedId, UPDATED_BLOCKS, OLD_DATE);

            expect((await storedDocument(updatedId))?.blocks).toEqual(UPDATED_BLOCKS);
            expect((await storedDocument(keptId))?.blocks).toEqual(BLOCKS);
        });
    });

    describe("when the client loaded a lesson without a document (expectedUpdatedAt is null)", () => {
        it("should create the document (a missing document is repaired, never an error)", async () => {
            const lessonId = newTestLessonId();

            const returned = await replaceLessonContent(db, lessonId, BLOCKS, null);

            expect(await storedDocument(lessonId)).toEqual({
                lessonId,
                schemaVersion: 1,
                updatedAt: expect.any(Date),
                blocks: BLOCKS,
            });
            expect(returned).toEqual({
                schemaVersion: 1,
                updatedAt: expect.any(Date),
                blocks: BLOCKS,
            });
        });

        it("should throw a conflict and leave the document untouched when one was created in the meantime", async () => {
            const lessonId = newTestLessonId();
            await insertDocument(lessonId);

            await expect(
                replaceLessonContent(db, lessonId, UPDATED_BLOCKS, null),
            ).rejects.toBeInstanceOf(LessonContentConflictError);

            expect((await storedDocument(lessonId))?.blocks).toEqual(BLOCKS);
        });
    });

    describe("when two saves happen at the same time", () => {
        it("should let exactly one replace win and give the other a conflict", async () => {
            const lessonId = newTestLessonId();
            await insertDocument(lessonId);

            const results = await Promise.allSettled([
                replaceLessonContent(db, lessonId, UPDATED_BLOCKS, OLD_DATE),
                replaceLessonContent(db, lessonId, UPDATED_BLOCKS, OLD_DATE),
            ]);

            const fulfilled = results.filter((r) => r.status === "fulfilled");
            const rejected = results.filter((r) => r.status === "rejected");
            expect(fulfilled).toHaveLength(1);
            expect(rejected).toHaveLength(1);
            expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
                LessonContentConflictError,
            );
        });

        it("should let exactly one creation win and give the other a conflict", async () => {
            const lessonId = newTestLessonId();

            const results = await Promise.allSettled([
                replaceLessonContent(db, lessonId, BLOCKS, null),
                replaceLessonContent(db, lessonId, UPDATED_BLOCKS, null),
            ]);

            expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
            const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
            expect(rejected).toHaveLength(1);
            expect(rejected[0].reason).toBeInstanceOf(LessonContentConflictError);
            expect(await lessonContents(db).countDocuments({ lessonId })).toBe(1);
        });
    });
});
