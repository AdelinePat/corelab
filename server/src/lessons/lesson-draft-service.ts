import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { findLessonById } from "./lesson-repository";
import {
    deleteLessonDraft,
    findLessonDraft,
    saveLessonDraft,
} from "./lesson-draft-repository";
import { LESSON_CONTENT_SCHEMA_VERSION } from "./lesson-content-repository";
import { lessonContentDraftSchema } from "./lessons-content/lesson-content-schema";
import { UnsupportedLessonSchemaVersionError } from "./lessons-content/lesson-content-error";
import { InvalidLessonContentError, LessonNotFoundError } from "./lesson-error";
import { LessonDraftNotFoundError } from "./lesson-draft-error";
import type { LessonDraft, SaveLessonDraftBody } from "./lesson-draft-types";

// a draft only exists for an active lesson (SQL is the source of truth)
async function checkLessonExists(pool: Pool, lessonId: number): Promise<void> {
    if (!(await findLessonById(pool, lessonId))) {
        throw new LessonNotFoundError(lessonId);
    }
}

export async function getLessonDraft(
    pool: Pool,
    db: Db,
    lessonId: number,
): Promise<LessonDraft> {
    await checkLessonExists(pool, lessonId);
    const draft = await findLessonDraft(db, lessonId);
    if (!draft) throw new LessonDraftNotFoundError(lessonId);
    return draft;
}

// autosave: the blocks are kept as they are (not normalized), so the admin finds
// exactly what they typed. Only their shape is checked; the strict checks are for "Publish".
export async function saveDraft(
    pool: Pool,
    db: Db,
    lessonId: number,
    body: SaveLessonDraftBody,
): Promise<LessonDraft> {
    await checkLessonExists(pool, lessonId);

    if (body.schemaVersion !== LESSON_CONTENT_SCHEMA_VERSION) {
        throw new UnsupportedLessonSchemaVersionError(
            body.schemaVersion,
            LESSON_CONTENT_SCHEMA_VERSION,
        );
    }
    const parsed = lessonContentDraftSchema.safeParse(body.blocks);
    if (!parsed.success) {
        throw new InvalidLessonContentError({ cause: parsed.error });
    }

    const draft: LessonDraft = {
        schemaVersion: LESSON_CONTENT_SCHEMA_VERSION,
        baseUpdatedAt: body.baseUpdatedAt ? new Date(body.baseUpdatedAt) : null,
        updatedAt: new Date(),
        blocks: parsed.data,
    };
    await saveLessonDraft(db, lessonId, draft);
    return draft;
}

// "Discard draft", and the cleanup after "Publish". No draft is not an error:
// asking twice gives the same result.
export async function discardDraft(
    pool: Pool,
    db: Db,
    lessonId: number,
): Promise<void> {
    await checkLessonExists(pool, lessonId);
    await deleteLessonDraft(db, lessonId);
}
