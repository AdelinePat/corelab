import type { Pool, PoolConnection } from "mysql2/promise";
import type { Db } from "mongodb";
import {
    findLessonById,
    saveNewLesson,
    updateLessonInDb,
} from "./lesson-repository";
import type { NewLesson, Lesson } from "./lesson-types";
import type { LessonContent } from "./lessons-content/lesson-content-types";

import {
    saveNewLessonContent,
    deleteLessonContent,
    replaceLessonContent,
} from "./lesson-content-repository";
import {
    FailToCreateLessonDocument,
    InvalidLessonContentError,
    LessonNotFoundError,
    FailToUpdateLessonDocument,
} from "./lesson-error";
import type { RamErrorOptions } from "../errors/ram-error";
import {
    lessonContentSchema,
    lessonContentDraftSchema,
} from "./lessons-content/lesson-content-schema";
import { parseHtml } from "../html/html-parser";
import { EmptyLessonContentError } from "./lessons-content/lesson-content-error";
import { normalizeLessonContent } from "./lessons-content/lesson-content-normalize";

async function saveMongoLesson(
    db: Db,
    lessonId: number,
    content: LessonContent,
) {
    try {
        await saveNewLessonContent(db, lessonId, content);
    } catch (error) {
        const options: RamErrorOptions = { cause: error };
        throw new FailToCreateLessonDocument(options);
    }
}

async function updateMongoLesson(
    db: Db,
    lessonId: number,
    content: LessonContent,
) {
    try {
        await replaceLessonContent(db, lessonId, content);
    } catch (error) {
        throw new FailToUpdateLessonDocument({ cause: error });
    }
}

async function commitLessonCreation(conn: PoolConnection, db: Db, id: number) {
    try {
        await conn.commit();
    } catch (error) {
        // Mongo succeeded but SQL commit failed → undo Mongo instead
        await deleteLessonContent(db, id).catch((cleanupError) =>
            console.log({ id, cleanupError }, "mongo cleanup failed"),
        );
        throw error;
    }
}

function parseLessonContent(content: unknown): LessonContent {
    const parsed = lessonContentSchema.safeParse(content);
    if (!parsed.success) {
        throw new InvalidLessonContentError({ cause: parsed.error });
    }
    return parsed.data;
}

export async function importLessonFromHtml(
    pool: Pool,
    db: Db,
    lesson: NewLesson,
    html: string,
) {
    const content = parseHtml(html); // throws HtmlParseError & co.
    if (content.length === 0) throw new EmptyLessonContentError();
    return createLesson(pool, db, lesson, content);
}

export async function createLesson(
    pool: Pool,
    db: Db,
    lesson: NewLesson,
    content: LessonContent,
): Promise<Lesson> {
    const validContent = parseLessonContent(content);
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        const id = await saveNewLesson(conn, lesson);
        await saveMongoLesson(db, id, validContent);
        await commitLessonCreation(conn, db, id);
        return { id, ...lesson };
    } catch (error) {
        await conn
            .rollback()
            .catch((error) => console.log({ error }, "rollback failed"));
        throw error;
    } finally {
        conn.release(); // always, or you leak connections
    }
}

export async function updateLessonMetadata(
    pool: Pool,
    lesson: Lesson,
): Promise<Lesson> {
    const editedLesson = await updateLessonInDb(pool, lesson);
    if (!editedLesson) {
        throw new LessonNotFoundError(lesson.id);
    }
    return editedLesson;
}

// Test updateLessonContent function
function parseDraftContent(content: unknown): LessonContent {
    const parsed = lessonContentDraftSchema.safeParse(content);
    if (!parsed.success)
        throw new InvalidLessonContentError({ cause: parsed.error });
    return parsed.data;
}

export async function updateLessonContent(
    pool: Pool,
    db: Db,
    lessonId: number,
    content: unknown,
) {
    const lesson = await findLessonById(pool, lessonId);
    if (!lesson) throw new LessonNotFoundError(lessonId);

    const draft = parseDraftContent(content); // shape only
    const normalized = normalizeLessonContent(draft); // drop / trim / collapse
    if (normalized.length === 0) throw new EmptyLessonContentError();
    const valid = parseLessonContent(normalized); // strict: safe URLs, min(1), spans

    await updateMongoLesson(db, lessonId, valid);
    return valid; // normalized, so the editor can resync
}
