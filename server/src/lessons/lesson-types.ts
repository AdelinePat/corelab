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

export type UpdateLesson = NewLesson

// what comes back from the DB
export type Lesson = NewLesson & {
    id: number;
};

export type LessonMetadata = Lesson & {
    availableFrom: Date | null;
};
