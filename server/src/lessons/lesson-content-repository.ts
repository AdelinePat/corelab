import type { Db, Collection } from 'mongodb';
import { MongoServerError } from 'mongodb';
import type { LessonNode } from './lesson-types';
import type { LessonContent } from './lesson-types';
import { LessonContentAlreadyExistsError } from './lesson-error';

const LESSON_CONTENTS_COLLECTION = 'lesson_contents';
const LESSON_CONTENT_SCHEMA_VERSION = 1;

export function lessonContents(db: Db): Collection<LessonContent> {
    return db.collection<LessonContent>(LESSON_CONTENTS_COLLECTION);
}

function doesLessonAlreadyExist(err: unknown): err is MongoServerError {
    return (
        err instanceof MongoServerError &&
        err.code === 11000 &&
        err.keyPattern?.lessonId === 1
    );
}

export async function saveNewLessonContent(
    db: Db,
    lessonId: number,
    nodes: LessonNode[],
): Promise<void> {
    try {
        await lessonContents(db).insertOne({
            lessonId,
            schemaVersion: LESSON_CONTENT_SCHEMA_VERSION,
            updatedAt: new Date(),
            nodes,
        });
    } catch (error) {
        if (doesLessonAlreadyExist(error)) {
            throw new LessonContentAlreadyExistsError();
        }
        throw error;
    }
}

export async function findLessonContentByLessonId(
    db: Db,
    lessonId: number,
): Promise<LessonContent | null> {
    const document = await lessonContents(db).findOne({ lessonId });
    if (!document) return null;

    return {
        lessonId: document.lessonId,
        schemaVersion: document.schemaVersion,
        updatedAt: document.updatedAt,
        nodes: document.nodes,
    };
}
