import { z } from "zod";
import { NewCourseSchema, CourseSchema } from "./course-types";

export const CourseParamsSchema = z.strictObject({
    courseId: z.coerce.number().int().min(1),
});

export const CreateCourseBodySchema = NewCourseSchema.extend({
    title: z.string().min(1).max(1000),
    description: z.string().min(1).max(1000).nullable(),
}).partial({ description: true });

export type NewCourseRequest = z.infer<typeof CreateCourseBodySchema>;