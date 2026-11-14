import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import type { Db, MongoClient } from "mongodb";
import { createMongoClient } from "../databases/mongo-connection"; // adjust to your file name
import { readMongoConfig } from "../databases/mongo-config";
import {
    saveNewLessonContent,
    findLessonContentByLessonId,
    deleteLessonContent,
    lessonContents,
} from "./lesson-content-repository";
import { LessonContentAlreadyExistsError } from "./lesson-error";
import type { LessonContent } from "./lessons-content/lesson-content-types";
import {
    LessonBlockType,
    LessonInlineType,
} from "./lessons-content/lesson-content-enum";
// Real lesson ids stay far below this value: never use these ids outside tests.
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

// Hands out a unique id AND registers it for cleanup, before any save happens.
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
