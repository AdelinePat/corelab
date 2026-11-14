import type { Pool, PoolConnection } from "mysql2/promise";
import type { Db } from "mongodb";
import { saveNewLesson, softDeleteLessonInDb } from "./lesson-repository";
import type { NewLesson, Lesson } from "./lesson-types";
import type { LessonContent } from "./lessons-content/lesson-content-types";
import {
    saveNewLessonContent,
    deleteLessonContent,
} from "./lesson-content-repository";
import { FailToCreateLessonDocument } from "./lesson-error";
import type { RamErrorOptions } from "../errors/ram-error";
import { lessonContentSchema } from "./lessons-content/lesson-content-schema";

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

export async function createLesson(
    pool: Pool,
    db: Db,
    lesson: NewLesson,
    content: LessonContent,
): Promise<Lesson> {
    const validContent = lessonContentSchema.parse(content);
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

export async function softDeleteLesson(pool: Pool, id: number) {
    const result = await softDeleteLessonInDb(pool, id);
}
