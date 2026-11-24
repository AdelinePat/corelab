
import { z } from "zod";
import { LessonMetadataSchema } from "../lessons/lesson-types";

// What the service creates
export const NewCourseSchema = z.strictObject({
    title: z.string(),
    description: z.string().nullable(),
});

export type NewCourse = z.infer<typeof NewCourseSchema>;


// What comes back from the DB
export const CourseSchema = NewCourseSchema.extend({
    id: z.number().int(),
});

export type Course = z.infer<typeof CourseSchema>;


// Course with active flag
export const CourseWithActiveFlagSchema = CourseSchema.extend({
    isActive: z.boolean(),
});

export type CourseWithActiveFlag =
    z.infer<typeof CourseWithActiveFlagSchema>;


// Course with lessons
export const CourseWithLessonsSchema = CourseSchema.extend({
    lessons: z.array(LessonMetadataSchema),
});

export type CourseWithLessons =
    z.infer<typeof CourseWithLessonsSchema>;
