import { z } from "zod";
import { Role } from "../users/user-types";
import { ErrorResponseSchema } from "../api-documentation/error-response-schema";
import { routeSchema } from "../api-documentation/route-schemas";
import { LessonReadSchema } from "./lesson-read-types";

export const LessonReadParamsSchema = z.strictObject({
    lessonId: z.coerce.number().int().min(1),
});

// POST /api/me/lessons/:lessonId/read
export const markLessonAsReadSchema = routeSchema({
    tags: ["Progress"],
    summary: "Mark a lesson as read",
    description:
        "Marks a lesson without exam as read for the authenticated student. Marking it again keeps the first date. A lesson with an exam is done by passing its exam (422).",
    roles: [Role.Student],
    params: LessonReadParamsSchema,
    response: {
        200: LessonReadSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
        422: ErrorResponseSchema,
    },
});
