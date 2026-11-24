import { z } from "zod";
import { routeSchema } from "../api-documentation/route-schemas";
import { ErrorResponseSchema } from "../api-documentation/error-response-schema";
import { Role } from "../users/user-types";
import { CourseParamsSchema } from "../courses/course-schemas";

import {
    LessonParamsSchema,
    StudentLessonParamsSchema,
    ImportLessonBodySchema,
    UpdateLessonBodySchema,
    UpdateLessonContentSchema,
} from "./lesson-schemas";

import {
    LessonSchema,
    LessonAndContentSchema,
    LessonContentDocumentSchema,
} from "./lesson-types";

const tag = "Lessons";

export const importLessonSchema = routeSchema({
    tags: [tag],
    summary: "Import a lesson",
    description: "Import an HTML file to create a lesson in a course",
    roles: [Role.Admin],
    params: CourseParamsSchema,
    body: ImportLessonBodySchema,
    response: {
        201: LessonSchema,
        400: ErrorResponseSchema,
    },
});

export const updateLessonSchema = routeSchema({
    tags: [tag],
    summary: "Update lesson metadata",
    description: "Update a lesson's metadata",
    roles: [Role.Admin],
    params: LessonParamsSchema,
    body: UpdateLessonBodySchema,
    response: {
        200: LessonSchema,
        400: ErrorResponseSchema,
    },
});

export const updateLessonContentSchema = routeSchema({
    tags: [tag],
    summary: "Update lesson content",
    description: "Replace the content of a lesson",
    roles: [Role.Admin],
    params: LessonParamsSchema,
    body: UpdateLessonContentSchema,
    response: {
        200: LessonContentDocumentSchema,
        400: ErrorResponseSchema,
    },
});

export const getLessonSchema = routeSchema({
    tags: [tag],
    summary: "Get lesson",
    description: "Get a lesson, including its metadata and content",
    roles: [Role.Admin],
    params: LessonParamsSchema,
    response: {
        200: LessonAndContentSchema,
        400: ErrorResponseSchema,
    },
});

export const studentGetLessonSchema = routeSchema({
    tags: [tag],
    summary: "Get lesson as a student",
    description: "Get a lesson available to the authenticated student",
    roles: [Role.Student],
    params: StudentLessonParamsSchema,
    response: {
        200: LessonAndContentSchema,
        400: ErrorResponseSchema,
    },
});
