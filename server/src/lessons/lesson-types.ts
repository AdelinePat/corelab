import type { LessonContent } from "./lessons-content/lesson-content-types";

// what we store
export type StoredLessonContent = {
    lessonId: number;
    schemaVersion: number;
    updatedAt: Date;
    blocks: LessonContent;
};

// what the service gives to the repository
export type NewLesson = {
    courseId: number;
    title: string;
    position: number;
};

export type UpdateLesson = NewLesson // TODO should it also take updatedAt field too?

// what the client sends to replace a lesson's content
export type UpdateLessonContent = {
    schemaVersion: number;
    updatedAt: string | null; // ISO string (JSON has no Date); null = the lesson has no document yet
    blocks: unknown; // untrusted: zod validates it in the service
};

// what comes back from the DB
export type Lesson = NewLesson & {
    id: number;
};

export type LessonMetadata = Lesson & {
    availableFrom: Date | null;
};

export type LessonContentDocument = Omit<StoredLessonContent, "lessonId">;
// { schemaVersion, updatedAt, blocks }

export type LessonAndContent = {
    metadata: LessonMetadata; // null for availableFrom means no release restriction, and is always null when read outside a class context
    content: Omit<LessonContentDocument, "updatedAt"> & {
        updatedAt: Date | null; // null = the lesson has no document yet (same meaning as in UpdateLessonContent)
    };
};
// one row of lesson_release: when a lesson opens for one class.
// availableFrom null = no restriction (the row does not exist)
export type LessonRelease = {
    classId: number;
    lessonId: number;
    availableFrom: Date | null;
};