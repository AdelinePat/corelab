import type { Pool, PoolConnection } from "mysql2/promise";
import type { Db } from "mongodb";
import { saveNewLesson, softDeleteLessonInDb } from "./lesson-repository";
import type { NewLesson, Lesson, LessonNode } from "./lesson-types";
import {
    saveNewLessonContent,
    deleteLessonContent,
} from "./lesson-content-repository";
import { FailToCreateLessonDocument } from "./lesson-error";
import type { RamErrorOptions } from "../errors/ram-error";

async function saveMongoLesson(db: Db, lessonId: number, nodes: LessonNode[]) {
    try {
        await saveNewLessonContent(db, lessonId, nodes);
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
    nodes: LessonNode[],
): Promise<Lesson> {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        const id = await saveNewLesson(conn, lesson);
        await saveMongoLesson(db, id, nodes);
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
