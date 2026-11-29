import { z } from "zod";

// answer of POST /api/me/lessons/:lessonId/read
export const LessonReadSchema = z.strictObject({
    lessonId: z.number().int(),
    readAt: z.date(), // the FIRST time the student marked it: marking again keeps this date
});

export type LessonRead = z.infer<typeof LessonReadSchema>;
