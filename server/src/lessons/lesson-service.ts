import type { Pool, PoolConnection } from "mysql2/promise";
import type { Db } from "mongodb";
import {
    findLessonById,
    saveNewLesson,
    updateLessonInDb,
    findLessonAvailableToStudent,
    getLessonByCourseIdAndTitle,
} from "./lesson-repository";
import { isLessonUnlockedForStudent } from "./lesson-unlock";
import type {
    NewLesson,
    Lesson,
    UpdateLessonContent,
    LessonContentDocument,
    LessonAndContent,
    LessonMetadata,
} from "./lesson-types";
import type { LessonContent } from "./lessons-content/lesson-content-types";
import {
    saveNewLessonContent,
    deleteLessonContent,
    replaceLessonContent,
    findLessonContentByLessonId,
    LESSON_CONTENT_SCHEMA_VERSION,
} from "./lesson-content-repository";
import {
    FailToCreateLessonDocument,
    InvalidLessonContentError,
    LessonNotFoundError,
    FailToUpdateLessonDocument,
} from "./lesson-error";
import {
    lessonContentSchema,
    lessonContentDraftSchema,
} from "./lessons-content/lesson-content-schema";
import { parseHtml } from "../html/html-parser";
import {
    EmptyLessonContentError,
    LessonContentConflictError,
    UnsupportedLessonSchemaVersionError,
} from "./lessons-content/lesson-content-error";
import { normalizeLessonContent } from "./lessons-content/lesson-content-normalize";

async function saveMongoLesson(
    db: Db,
    lessonId: number,
    content: LessonContent,
) {
    try {
        await saveNewLessonContent(db, lessonId, content);
    } catch (error) {
        throw new FailToCreateLessonDocument({ cause: error });
    }
}

async function updateMongoLesson(
    db: Db,
    lessonId: number,
    content: LessonContent,
    expectedUpdatedAt: Date | null,
): Promise<LessonContentDocument> {
    try {
        return await replaceLessonContent(
            db,
            lessonId,
            content,
            expectedUpdatedAt,
        );
    } catch (error) {
        if (error instanceof LessonContentConflictError) throw error;
        throw new FailToUpdateLessonDocument({ cause: error });
    }
}

async function commitLessonCreation(conn: PoolConnection, db: Db, id: number) {
    try {
        await conn.commit();
    } catch (error) {
        // Mongo succeeded but SQL commit failed â†’ undo Mongo instead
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
    body: UpdateLessonContent,
): Promise<LessonContentDocument> {
    const lesson = await findLessonById(pool, lessonId);
    if (!lesson) throw new LessonNotFoundError(lessonId);

    checkContentSchema(body);

    const draft = parseDraftContent(body.blocks); // shape only
    const normalized = normalizeLessonContent(draft); // drop / trim / collapse
    if (normalized.length === 0) throw new EmptyLessonContentError();
    const valid = parseLessonContent(normalized); // strict: safe URLs, min(1), spans

    const expectedUpdatedAt = body.updatedAt ? new Date(body.updatedAt) : null;
    return await updateMongoLesson(db, lessonId, valid, expectedUpdatedAt); // normalized, so the editor can resync
}

export function checkContentSchema(body: UpdateLessonContent): void {
    if (body.schemaVersion !== LESSON_CONTENT_SCHEMA_VERSION) {
        throw new UnsupportedLessonSchemaVersionError(
            body.schemaVersion,
            LESSON_CONTENT_SCHEMA_VERSION,
        );
    }
}

export async function getLesson(
    pool: Pool,
    db: Db,
    lessonId: number,
): Promise<LessonAndContent> {
    const lesson = await findLessonById(pool, lessonId);
    if (!lesson) throw new LessonNotFoundError(lessonId);

    // no class context for an admin: no release date to read
    return withContent(db, { ...lesson, availableFrom: null });
}

// shared with the future student version: it will check access, then build its own metadata
async function withContent(
    db: Db,
    metadata: LessonMetadata,
): Promise<LessonAndContent> {
    const stored = await findLessonContentByLessonId(db, metadata.id);
    const content = stored
        ? {
              schemaVersion: stored.schemaVersion,
              updatedAt: stored.updatedAt,
              blocks: stored.blocks,
          }
        : {
              schemaVersion: LESSON_CONTENT_SCHEMA_VERSION,
              updatedAt: null,
              blocks: [],
          };

    return { metadata, content };
}

export async function studentGetLesson(
    pool: Pool,
    db: Db,
    userId: number,
    courseId: number,
    lessonId: number,
): Promise<LessonAndContent> {
    // one query answers the whole access question: class, course assignment,
    // archived flags, lesson in that course, release date reached
    const metadata = await findLessonAvailableToStudent(
        pool,
        userId,
        courseId,
        lessonId,
        new Date(),
    );

    // null means no access, whatever the reason: always the same 404
    if (!metadata) throw new LessonNotFoundError(lessonId);

    // RAM-77: the exam of the previous lesson is not passed yet.
    // Same 404 as "no access": a locked lesson is not readable at all.
    if (!(await isLessonUnlockedForStudent(pool, userId, metadata))) {
        throw new LessonNotFoundError(lessonId);
    }

    return withContent(db, metadata);
}
