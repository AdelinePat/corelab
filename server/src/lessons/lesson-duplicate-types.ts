import { z } from "zod";
import { LessonSchema } from "./lesson-types";

// what the admin sends: the course to copy into (the same course when left out)
export const DuplicateLessonBodySchema = z.strictObject({
    courseId: z.number().int().min(1).optional(),
});
export type DuplicateLessonBody = z.infer<typeof DuplicateLessonBodySchema>;

// the new lesson, and whether the MCQ came with it (false: the source had none)
export const DuplicatedLessonSchema = LessonSchema.extend({
    examCopied: z.boolean(),
});
export type DuplicatedLesson = z.infer<typeof DuplicatedLessonSchema>;
