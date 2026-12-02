import { z } from "zod";
import { routeSchema } from "../api-documentation/route-schemas";
import { ErrorResponseSchema } from "../api-documentation/error-response-schema";
import { Role } from "../users/user-types";
import { ExamAttemptDetailSchema, ExamHistorySchema } from "./exam-history-types";

const PositiveIdSchema = z.coerce.number().int().min(1);

// ?courseId=&lessonId= : both optional, to narrow the history
export const ExamHistoryQuerySchema = z.strictObject({
    courseId: PositiveIdSchema.optional(),
    lessonId: PositiveIdSchema.optional(),
});
export type ExamHistoryQuery = z.infer<typeof ExamHistoryQuerySchema>;

export const ExamHistoryUserParamsSchema = z.strictObject({
    userId: PositiveIdSchema,
});

export const ExamAttemptParamsSchema = z.strictObject({
    attemptId: PositiveIdSchema,
});

const tag = "Exam history";

export const getMyExamHistoryRouteSchema = routeSchema({
    tags: [tag],
    summary: "My exam history",
    description:
        "Every MCQ attempt of the authenticated student, grouped by course then lesson (newest attempt first). Optional filters: ?courseId= and ?lessonId=. Only the lessons with at least one attempt are listed.",
    roles: [Role.Student],
    querystring: ExamHistoryQuerySchema,
    response: {
        200: ExamHistorySchema,
        400: ErrorResponseSchema,
    },
});

export const getStudentExamHistoryRouteSchema = routeSchema({
    tags: [tag],
    summary: "Exam history of a student",
    description:
        "Every MCQ attempt of one student, grouped by course then lesson (newest attempt first). Optional filters: ?courseId= and ?lessonId=.",
    roles: [Role.Admin],
    params: ExamHistoryUserParamsSchema,
    querystring: ExamHistoryQuerySchema,
    response: {
        200: ExamHistorySchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});

export const getExamAttemptDetailRouteSchema = routeSchema({
    tags: [tag],
    summary: "Detail of an attempt",
    description:
        "One attempt with every question of the exam version taken and, for each choice, whether it was ticked by the student and whether it is correct. answersRecorded is false for attempts made before the answers were saved.",
    roles: [Role.Admin],
    params: ExamAttemptParamsSchema,
    response: {
        200: ExamAttemptDetailSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});
