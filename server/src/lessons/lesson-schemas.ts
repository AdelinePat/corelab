import { z } from "zod";
import { CourseParamsSchema } from "../courses/course-schemas";
import { NewLessonSchema, UpdateLessonContentSchema } from "./lesson-types";
import { bufferSchema } from "../api-documentation/route-schemas";
export const LessonParamsSchema = z.strictObject({
    lessonId: z.coerce.number().int().min(1),
});

export const StudentLessonParamsSchema = CourseParamsSchema.extend({
    lessonId: z.coerce.number().int().min(1),
});

// Almost duplicate NewLessonSchema???
// export const UpdateLessonBodySchema = NewLessonSchema.extend({
//     courseId: z.number().int().min(1),
//     title: z.string().min(1).max(255),
//     position: z.coerce.number().int().min(1),
// });

export const ImportLessonBodySchema = NewLessonSchema.pick({
    title: true,
    position: true,
}).extend({
    title: z.string().min(1).max(255),
    position: z.coerce.number().int().min(1),
    file: bufferSchema()
});

export const UpdateLessonBodySchema = NewLessonSchema.extend({
    title: z.string().min(1).max(255),
    position: z.coerce.number().int().min(1),
});

export { UpdateLessonContentSchema };


