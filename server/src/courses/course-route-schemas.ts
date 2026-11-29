import { z } from "zod";
import { routeSchema } from "../api-documentation/route-schemas";
import { ErrorResponseSchema } from "../api-documentation/error-response-schema";
import { Role } from "../users/user-types";

import {
    CourseParamsSchema,
    CreateCourseBodySchema,
} from "./course-schemas";

import {
    CourseSchema,
    CourseWithLessonsSchema,
} from "./course-types";
import { LessonSchema } from "../lessons/lesson-types";

const tag = "Courses";

export const getCoursesSchema = routeSchema({
    tags: [tag],
    summary: "List courses",
    description: "List all active courses",
    roles: [Role.Admin],
    response: {
        200: z.array(CourseSchema),
    },
});

export const getCourseByIdSchema = routeSchema({
    tags: [tag],
    summary: "Get course",
    description: "Get a course by its ID",
    roles: [Role.Admin],
    params: CourseParamsSchema,
    response: {
        200: CourseSchema,
        400: ErrorResponseSchema,
    },
});

export const getStudentCoursesSchema = routeSchema({
    tags: [tag],
    summary: "List student courses",
    description: "List courses assigned to the authenticated student's class",
    roles: [Role.Student],
    response: {
        200: z.array(CourseSchema),
    },
});

export const getStudentCourseByIdSchema = routeSchema({
    tags: [tag],
    summary: "Get student course",
    description: "Get a course and its available lessons",
    roles: [Role.Student],
    params: CourseParamsSchema,
    response: {
        200: CourseWithLessonsSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema, // no class, unknown course, or course not assigned to the class
    },
});

export const createCourseSchema = routeSchema({
    tags: [tag],
    summary: "Create course",
    description: "Create a new course",
    roles: [Role.Admin],
    body: CreateCourseBodySchema,
    response: {
        201: CourseSchema,
        400: ErrorResponseSchema,
    },
});

export const getCourseLessonsSchema = routeSchema({
    tags: [tag],
    summary: "List the lessons of a course",
    description:
        "Every lesson of a course that is not archived, sorted by position. No class needed (so no release date).",
    roles: [Role.Admin],
    params: CourseParamsSchema,
    response: {
        200: z.array(LessonSchema),
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});
