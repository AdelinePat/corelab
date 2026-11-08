import type { LessonMetadata } from "../lessons/lesson-types";
import type { ClassRoom } from "../classes/class-types";

export type NewCourse = {
    title: string;
    description: string | null;
};

// what comes back from the DB
export type Course = NewCourse & {
    id: number;
};

export type CourseWithActiveFlag = Course & {
    isActive: boolean;
};

export type CourseWithLessons = Course & {
    lessons: LessonMetadata[];
};