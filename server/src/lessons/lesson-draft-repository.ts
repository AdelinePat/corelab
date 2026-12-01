import type { Collection, Db } from "mongodb";
import { isDuplicateEntry } from "../databases/mongo-error-helper";
import type { LessonDraft, StoredLessonDraft } from "./lesson-draft-types";

const LESSON_DRAFTS_COLLECTION = "lesson_drafts";

export function lessonDrafts(db: Db): Collection<StoredLessonDraft> {
    return db.collection<StoredLessonDraft>(LESSON_DRAFTS_COLLECTION);
}

export async function findLessonDraft(
    db: Db,
    lessonId: number,
): Promise<LessonDraft | null> {
    const document = await lessonDrafts(db).findOne({ lessonId });
    if (!document) return null;

    return {
        schemaVersion: document.schemaVersion,
        baseUpdatedAt: document.baseUpdatedAt,
        updatedAt: document.updatedAt,
        blocks: document.blocks,
    };
}

// one draft per lesson: the new one replaces the previous one, or is created
export async function saveLessonDraft(
    db: Db,
    lessonId: number,
    draft: LessonDraft,
): Promise<void> {
    const filter = { lessonId };
    const document = { lessonId, ...draft };
    try {
        await lessonDrafts(db).replaceOne(filter, document, { upsert: true });
    } catch (error) {
        // two first saves at the same time: the other one created it, replace it now
        if (!isDuplicateEntry(error)) throw error;
        await lessonDrafts(db).replaceOne(filter, document);
    }
}

// true when there was a draft to delete
export async function deleteLessonDraft(
    db: Db,
    lessonId: number,
): Promise<boolean> {
    const result = await lessonDrafts(db).deleteOne({ lessonId });
    return result.deletedCount > 0;
}
