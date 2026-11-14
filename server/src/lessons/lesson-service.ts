import type { Pool, PoolConnection } from "mysql2/promise";
import type { Db } from "mongodb";
import {
    saveNewLesson,
    softDeleteLessonInDb,
    updateLessonInDb,
} from "./lesson-repository";
import type { NewLesson, Lesson } from "./lesson-types";
import type { LessonContent } from "./lessons-content/lesson-content-types";
import {
    saveNewLessonContent,
    deleteLessonContent,
} from "./lesson-content-repository";
import {
    FailToCreateLessonDocument,
    InvalidLessonContentError,
    LessonNotFoundError,
} from "./lesson-error";
import type { RamErrorOptions } from "../errors/ram-error";
import { lessonContentSchema } from "./lessons-content/lesson-content-schema";
import { parseHtml } from "../html/html-parser";
import { HtmlEmptyLessonError } from "../html/html-parser-error";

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

function parseLessonContent(content: LessonContent): LessonContent {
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
    if (content.length === 0) throw new HtmlEmptyLessonError();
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

export async function updateLesson(
    pool: Pool,
    lesson: Lesson,
): Promise<Lesson> {
    const editedLesson = await updateLessonInDb(pool, lesson);
    if (!editedLesson) {
        throw new LessonNotFoundError(lesson.id);
    }
    return editedLesson;
}

export async function softDeleteLesson(pool: Pool, id: number) {
    const result = await softDeleteLessonInDb(pool, id);
}
