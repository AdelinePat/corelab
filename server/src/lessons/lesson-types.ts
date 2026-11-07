import type { HtmlBlockNode } from '../html/html-parser-types';   // your teammate's file

// the single place that depends on the teammate's type
export type LessonNode = HtmlBlockNode;

// what we store
export type LessonContent = {
    lessonId: number;
    schemaVersion: number;
    updatedAt: Date;
    nodes: LessonNode[];
};

// what the service gives to the repository
export type NewLesson = {
    courseId: number;
    title: string;
    position: number;
};

// what comes back from the DB
export type Lesson = NewLesson & {
    id: number;
};

export type LessonMetadata = Lesson & {
    availableFrom: Date | null,
};
