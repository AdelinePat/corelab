import { Role } from "../users/user-types";
import { routeSchema } from "../api-documentation/route-schemas";
import { z } from "zod";
import {
    classIdParamsSchema,
    classAndCourseIdParamsSchema,
    classAndLessonIdParamsSchema,
    idArrayBodySchema,
    NewClassRoomSchema,
    ClassRoomSchema,
    ClassRoomAndMembersSchema,
    ClassRoomsSchema,
} from "./class-schemas";
import {
    LessonMetadataSchema,
    LessonReleaseSchema,
} from "../lessons/lesson-types";
import { ErrorResponseSchema } from "../api-documentation/error-response-schema";
import { CourseSchema } from "../courses/course-types";
import { nullableISOStringDateSchema } from "../api-documentation/route-schemas";

const tag = "Classes";

export const updateClassSchema = routeSchema({
    tags: [tag],
    summary: "Edit a class",
    description: "Edit an existing classroom.",
    roles: [Role.Admin],
    params: classIdParamsSchema,
    body: NewClassRoomSchema,
    response: {
        200: ClassRoomSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});

export const createClassSchema = routeSchema({
    tags: [tag],
    summary: "Create a class",
    description: "Creates a new classroom.",
    roles: [Role.Admin],
    body: NewClassRoomSchema,
    response: {
        201: ClassRoomSchema,
        400: ErrorResponseSchema,
    },
});

export const getClassSchema = routeSchema({
    tags: [tag],
    summary: "Get a class",
    description: "Returns a classroom and its members.",
    roles: [Role.Admin],
    params: classIdParamsSchema,
    response: {
        200: ClassRoomAndMembersSchema,
        404: ErrorResponseSchema,
    },
});

export const getClassesSchema = routeSchema({
    tags: [tag],
    summary: "List all classes",
    description: "Returns all classrooms.",
    roles: [Role.Admin],
    response: {
        200: ClassRoomsSchema,
    },
});

export const classCoursesSchema = routeSchema({
    tags: [tag],
    summary: "Assigns/remove courses from a class",
    description: "Assigns or removes courses from a classroom.",
    roles: [Role.Admin],
    params: classIdParamsSchema,
    body: idArrayBodySchema("courseIds"),
    response: {
        204: z.null(),
        400: ErrorResponseSchema,
    },
});

export const classMembersSchema = routeSchema({
    tags: [tag],
    summary: "Manage class members",
    description: "Adds or removes students from a classroom.",
    roles: [Role.Admin],
    params: classIdParamsSchema,
    body: idArrayBodySchema("userIds"),
    response: {
        204: z.null(),
        400: ErrorResponseSchema,
    },
});

export const setLessonReleaseSchema = routeSchema({
    tags: [tag],
    summary: "Set lesson availability",
    description:
        "Sets when a lesson becomes available to a classroom. Use null to remove the release restriction.",
    roles: [Role.Admin],
    params: classAndLessonIdParamsSchema,
    body: z.strictObject({
        availableFrom: nullableISOStringDateSchema(),
    }),
    response: {
        200: LessonReleaseSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});

export const getCoursesByClassSchema = routeSchema({
    tags: [tag],
    summary: "List class courses",
    description: "Returns the courses assigned to a classroom.",
    roles: [Role.Admin],
    params: classIdParamsSchema,
    response: {
        200: z.array(CourseSchema),
    },
});

export const getLessonsOfCourseForClassSchema = routeSchema({
    tags: [tag],
    summary: "Get lessons of a course for a class",
    description:
        "Returns the lessons of a course assigned to a classroom, with their release date for this classroom.",
    roles: [Role.Admin],
    params: classAndCourseIdParamsSchema,
    response: {
        200: z.array(LessonMetadataSchema),
        404: ErrorResponseSchema,
    },
});
