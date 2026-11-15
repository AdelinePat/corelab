import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import type { Db, MongoClient } from "mongodb";
import { createMongoClient } from "../databases/mongo-connection";
import { readMongoConfig } from "../databases/mongo-config";
import {
    saveNewLessonContent,
    findLessonContentByLessonId,
    deleteLessonContent,
    lessonContents,
    replaceLessonContent,
} from "./lesson-content-repository";
import { LessonContentAlreadyExistsError } from "./lesson-error";
import type { LessonContent } from "./lessons-content/lesson-content-types";
import {
    LessonBlockType,
    LessonInlineType,
} from "./lessons-content/lesson-content-enum";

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
                children: [
                    { type: LessonInlineType.Text, text: "Updated intro" },
                ],
            },
        },
        {
            type: LessonBlockType.Paragraph,
            content: {
                children: [
                    { type: LessonInlineType.Text, text: "Updated hello" },
                ],
            },
        },
    ];

    it("should return the document it stored", async () => {
        // Arrange
        const lessonId = newTestLessonId();

        // Act
        const returned = await replaceLessonContent(db, lessonId, BLOCKS);

        // Assert: same content as what is in Mongo, minus the lessonId
        const stored = await lessonContents(db).findOne(
            { lessonId },
            { projection: { _id: 0, lessonId: 0 } },
        );
        expect(returned).toEqual(stored);
        expect(returned).toEqual({
            schemaVersion: 1,
            updatedAt: expect.any(Date),
            blocks: BLOCKS,
        });
    });

    it("should return a fresh updatedAt when it replaces an existing document", async () => {
        // Arrange
        const lessonId = newTestLessonId();
        const oldDate = new Date("2020-01-01T00:00:00.000Z");
        await lessonContents(db).insertOne({
            lessonId,
            schemaVersion: 1,
            updatedAt: oldDate,
            blocks: BLOCKS,
        });

        // Act
        const returned = await replaceLessonContent(
            db,
            lessonId,
            UPDATED_BLOCKS,
        );

        // Assert
        expect(returned.updatedAt.getTime()).toBeGreaterThan(oldDate.getTime());
        expect(returned.blocks).toEqual(UPDATED_BLOCKS);
    });

    it("should replace the content when it already exists", async () => {
        // Arrange
        const lessonId = newTestLessonId();
        const oldDate = new Date("2020-01-01T00:00:00.000Z");

        await lessonContents(db).insertOne({
            lessonId,
            schemaVersion: 1,
            updatedAt: oldDate,
            blocks: BLOCKS,
        });

        // Act
        await replaceLessonContent(db, lessonId, UPDATED_BLOCKS);

        // Assert
        const stored = await lessonContents(db).findOne(
            { lessonId },
            { projection: { _id: 0 } },
        );

        expect(stored).toEqual({
            lessonId,
            schemaVersion: 1,
            updatedAt: expect.any(Date),
            blocks: UPDATED_BLOCKS,
        });
        expect(stored!.updatedAt.getTime()).toBeGreaterThan(oldDate.getTime());
    });

    it("should insert the content when no document exists yet (upsert on purpose: SQL is the source of truth)", async () => {
        // Arrange
        const lessonId = newTestLessonId();

        // Act
        await replaceLessonContent(db, lessonId, BLOCKS);

        // Assert
        const stored = await lessonContents(db).findOne(
            { lessonId },
            { projection: { _id: 0 } },
        );

        expect(stored).toEqual({
            lessonId,
            schemaVersion: 1,
            updatedAt: expect.any(Date),
            blocks: BLOCKS,
        });
    });

    it("should only replace the content of the requested lesson", async () => {
        // Arrange
        const updatedId = newTestLessonId();
        const keptId = newTestLessonId();

        await lessonContents(db).insertMany([
            {
                lessonId: updatedId,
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
        await replaceLessonContent(db, updatedId, UPDATED_BLOCKS);

        // Assert
        const updated = await lessonContents(db).findOne(
            { lessonId: updatedId },
            { projection: { _id: 0 } },
        );
        const kept = await lessonContents(db).findOne(
            { lessonId: keptId },
            { projection: { _id: 0 } },
        );

        expect(updated?.blocks).toEqual(UPDATED_BLOCKS);
        expect(kept?.blocks).toEqual(BLOCKS);
    });

    // it("creates the document when none exists for the lesson (SQL is the source of truth)", async () => {
    //     const lessonId = newTestLessonId()
    //     await replaceLessonContent(db, lessonId, BLOCKS);

    //     expect(await findLessonContentByLessonId(db, lessonId)).toMatchObject({
    //         lessonId: 99,
    //         blocks: BLOCKS,
    //     });
    // });
});
