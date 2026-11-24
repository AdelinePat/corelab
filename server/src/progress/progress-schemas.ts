
import { Role } from "../users/user-types";
import { ErrorResponseSchema } from "../api-documentation/error-response-schema";
import { routeSchema } from "../api-documentation/route-schemas";
import {
    CourseProgressSummarySchema,
    CourseProgressSchema,
    ClassProgressSchema,
    StudentProgressSchema,
} from "./progress-types";
import { z } from "zod";

export const MyCourseProgressParamsSchema = z.strictObject({
    courseId: z.coerce.number().int().min(1),
});

export const ClassProgressParamsSchema = z.strictObject({
    classId: z.coerce.number().int().min(1),
});

export const StudentProgressParamsSchema = z.strictObject({
    userId: z.coerce.number().int().min(1),
});

export type MyCourseProgressParams =
    z.infer<typeof MyCourseProgressParamsSchema>;

export type ClassProgressParams =
    z.infer<typeof ClassProgressParamsSchema>;

export type StudentProgressParams =
    z.infer<typeof StudentProgressParamsSchema>;




const tag = "Progress";

// GET /api/me/progress
export const getMyProgressSchema = routeSchema({
    tags: [tag],
    summary: "Get my progress",
    description: "Get the authenticated student's progress across their courses.",
    roles: [Role.Student],
    response: {
        200: CourseProgressSummarySchema.array(),
    },
});

// GET /api/me/courses/:courseId/progress
export const getMyCourseProgressSchema = routeSchema({
    tags: [tag],
    summary: "Get my course progress",
    description: "Get the authenticated student's progress for a course, including individual lessons.",
    roles: [Role.Student],
    params: MyCourseProgressParamsSchema,
    response: {
        200: CourseProgressSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});

// GET /api/classes/:classId/progress
export const getClassProgressSchema = routeSchema({
    tags: [tag],
    summary: "Get class progress",
    description: "Get the progress of every student in a class.",
    roles: [Role.Admin],
    params: ClassProgressParamsSchema,
    response: {
        200: ClassProgressSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});

// GET /api/users/:userId/progress
export const getStudentProgressSchema = routeSchema({
    tags: [tag],
    summary: "Get student progress",
    description: "Get an individual student's progress across their courses.",
    roles: [Role.Admin],
    params: StudentProgressParamsSchema,
    response: {
        200: StudentProgressSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});
