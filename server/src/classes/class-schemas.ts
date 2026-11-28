// class-schema.ts
import { z } from "zod";
import { UserWithActiveFlagSchema } from "../users/user-types";

// Reusable route params
export const classIdParamsSchema = z.strictObject({
    classId: z.coerce.number().int().min(1),
});

export const classAndCourseIdParamsSchema = z.strictObject({
    classId: z.coerce.number().int().min(1),
    courseId: z.coerce.number().int().min(1),
});

export const classAndLessonIdParamsSchema = z.strictObject({
    classId: z.coerce.number().int().min(1),
    lessonId: z.coerce.number().int().min(1),
});

// Reusable ID array body
export const idArrayBodySchema = (property: "userIds" | "courseIds") =>
    z.strictObject({
        [property]: z.array(z.coerce.number().int().min(1)).min(1).max(1000),
    });

// Classroom schemas
export const NewClassRoomSchema = z.strictObject({
    name: z.string().trim().min(1).max(255),
});

export const ClassRoomSchema = NewClassRoomSchema.extend({
    id: z.number().int(),
});

export const ClassRoomAndMembersSchema = ClassRoomSchema.extend({
    students: z.array(UserWithActiveFlagSchema),
});

// Responses
export const ClassRoomsSchema = z.array(ClassRoomSchema);

// Inferred types
export type ClassIdParams = z.infer<typeof classIdParamsSchema>;
export type ClassAndCourseIdParams = z.infer<
    typeof classAndCourseIdParamsSchema
>;
export type ClassAndLessonIdParams = z.infer<
    typeof classAndLessonIdParamsSchema
>;
