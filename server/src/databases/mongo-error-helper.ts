import { MongoServerError } from 'mongodb';

export function isDuplicateEntry(err: unknown): err is MongoServerError {
    return (
        err instanceof MongoServerError &&
        err.code === 11000 &&
        err.keyPattern?.lessonId === 1
    );
}