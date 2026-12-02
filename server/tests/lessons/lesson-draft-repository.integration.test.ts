import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import type { Db, MongoClient } from "mongodb";
import { createMongoClient } from "../../src/databases/mongo-connection";
import { readMongoConfig } from "../../src/databases/mongo-config";
import {
    deleteLessonDraft,
    findLessonDraft,
    lessonDrafts,
    saveLessonDraft,
} from "../../src/lessons/lesson-draft-repository";
import type { LessonDraft } from "../../src/lessons/lesson-draft-types";

const TEST_ID_START = 2_000_000;

let client: MongoClient;
let db: Db;
let nextTestId = TEST_ID_START;
let testLessonIds: number[] = [];

function newTestLessonId(): number {
    const id = nextTestId++;
    testLessonIds.push(id);
    return id;
}

function draftWith(text: string, baseUpdatedAt: Date | null = null): LessonDraft {
    return {
        schemaVersion: 1,
        baseUpdatedAt,
        updatedAt: new Date(),
        blocks: [{ type: "PARAGRAPH", content: { children: [{ type: "TEXT", text }] } }],
    };
}

beforeAll(async () => {
    const result = readMongoConfig(process.env);
    if (!result.ok) {
        throw new Error(`Cannot run integration tests: ${result.missing.join(", ")}`);
    }
    client = createMongoClient(result.config);
    await client.connect();
    db = client.db(result.config.database);
});

afterEach(async () => {
    await lessonDrafts(db).deleteMany({ lessonId: { $in: testLessonIds } });
    testLessonIds = [];
});

afterAll(async () => {
    await client.close();
});

describe("saveLessonDraft / findLessonDraft", () => {
    it("should create the draft when the lesson has none", async () => {
        // Arrange
        const lessonId = newTestLessonId();
        const base = new Date("2030-01-05T10:00:00Z");
        const draft = draftWith("Hello", base);

        // Act
        await saveLessonDraft(db, lessonId, draft);

        // Assert
        expect(await findLessonDraft(db, lessonId)).toEqual(draft);
    });

    it("should replace the previous draft, keeping one draft per lesson", async () => {
        // Arrange
        const lessonId = newTestLessonId();
        await saveLessonDraft(db, lessonId, draftWith("First"));
        const second = draftWith("Second");

        // Act
        await saveLessonDraft(db, lessonId, second);

        // Assert
        expect(await findLessonDraft(db, lessonId)).toEqual(second);
        expect(await lessonDrafts(db).countDocuments({ lessonId })).toBe(1);
    });

    it("should return null when the lesson has no draft", async () => {
        expect(await findLessonDraft(db, newTestLessonId())).toBeNull();
    });
});

describe("deleteLessonDraft", () => {
    it("should delete the draft and say there was one", async () => {
        // Arrange
        const lessonId = newTestLessonId();
        await saveLessonDraft(db, lessonId, draftWith("Hello"));

        // Act
        const deleted = await deleteLessonDraft(db, lessonId);

        // Assert
        expect(deleted).toBe(true);
        expect(await findLessonDraft(db, lessonId)).toBeNull();
    });

    it("should say false when there was no draft", async () => {
        expect(await deleteLessonDraft(db, newTestLessonId())).toBe(false);
    });
});
