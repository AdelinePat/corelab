import type { Db, Collection } from "mongodb";
import type { LessonContent } from "./lessons-content/lesson-content-types";
import type {
    LessonContentDocument,
    StoredLessonContent,
} from "./lesson-types";
import { LessonContentAlreadyExistsError } from "./lesson-error";
import { isDuplicateEntry } from "../databases/mongo-error-helper";

const LESSON_CONTENTS_COLLECTION = "lesson_contents";
export const LESSON_CONTENT_SCHEMA_VERSION = 1;

export function lessonContents(db: Db): Collection<StoredLessonContent> {
    return db.collection<StoredLessonContent>(LESSON_CONTENTS_COLLECTION);
}

export async function saveNewLessonContent(
    db: Db,
    lessonId: number,
    blocks: LessonContent,
): Promise<void> {
    try {
        await lessonContents(db).insertOne({
            lessonId,
            schemaVersion: LESSON_CONTENT_SCHEMA_VERSION,
            updatedAt: new Date(),
            blocks,
        });
    } catch (error) {
        if (isDuplicateEntry(error)) {
            throw new LessonContentAlreadyExistsError();
        }
        throw error;
    }
}

export async function findLessonContentByLessonId(
    db: Db,
    lessonId: number,
): Promise<StoredLessonContent | null> {
    const document = await lessonContents(db).findOne({ lessonId });
    if (!document) return null;

    return {
        lessonId: document.lessonId,
        schemaVersion: document.schemaVersion,
        updatedAt: document.updatedAt,
        blocks: document.blocks,
    };
}

export async function deleteLessonContent(
    db: Db,
    lessonId: number,
): Promise<void> {
    await lessonContents(db).deleteOne({ lessonId });
}

export async function replaceLessonContent(
    db: Db,
    lessonId: number,
    blocks: LessonContent,
): Promise<LessonContentDocument> {
    const document: LessonContentDocument = {
        schemaVersion: LESSON_CONTENT_SCHEMA_VERSION,
        updatedAt: new Date(),
        blocks,
    };
    await lessonContents(db).replaceOne(
        { lessonId },
        {
            lessonId,
            ...document,
        },
        // upsert on purpose: SQL is the source of truth, a missing document is repaired, never an error
        { upsert: true },
    );
    return document;
}
