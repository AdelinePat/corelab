import { z } from "zod";
import {
    lessonContentSchema,
    lessonContentDraftSchema,
} from "./lessons-content/lesson-content-schema";
import {
    nullableISOStringOrDateSchema,
    nullableDateSchema,
} from "../api-documentation/route-schemas";
// Content document without lessonId
export const LessonContentDocumentSchema = z.strictObject({
    schemaVersion: z.number().int(),
    updatedAt: z.date(), // TODO create another schema? one with string, the other with date?? how to handle that?
    blocks: lessonContentSchema,
});

export type LessonContentDocument = z.infer<typeof LessonContentDocumentSchema>;

// What we store
export const StoredLessonContentSchema = LessonContentDocumentSchema.extend({
    lessonId: z.number().int(),
});

export type StoredLessonContent = z.infer<typeof StoredLessonContentSchema>;

// What the service gives to the repository
export const NewLessonSchema = z.strictObject({
    courseId: z.number().int().min(1),
    title: z.string().min(1).max(255),
    position: z.coerce.number().int().min(1),
});

export type NewLesson = z.infer<typeof NewLessonSchema>;

// What the service gives to the repository when updating
export const UpdateLessonSchema = NewLessonSchema;

export type UpdateLesson = z.infer<typeof UpdateLessonSchema>;

// What the client sends to replace a lesson's content
export const lessonContentRequestSchema = z
    .array(z.unknown())
    .max(1000)
    .transform(
        (blocks): z.output<typeof lessonContentDraftSchema> =>
            blocks as z.output<typeof lessonContentDraftSchema>,
    );

export const UpdateLessonContentSchema = z.strictObject({
    schemaVersion: z.coerce.number().int().min(1),
    updatedAt: z.iso.datetime().nullable(),
    blocks: lessonContentRequestSchema,
});

export type UpdateLessonContent = z.infer<typeof UpdateLessonContentSchema>;

// What comes back from the DB
export const LessonSchema = NewLessonSchema.extend({
    id: z.number().int(),
});

export type Lesson = z.infer<typeof LessonSchema>;

// Lesson with release metadata
export const LessonMetadataSchema = LessonSchema.extend({
    availableFrom: nullableISOStringOrDateSchema(),
    // availableFrom: nullableDateSchema(),
});

export type LessonMetadata = z.infer<typeof LessonMetadataSchema>;

// Lesson and its content
export const LessonAndContentSchema = z.strictObject({
    metadata: LessonMetadataSchema,
    content: LessonContentDocumentSchema.omit({
        updatedAt: true,
    }).extend({
        updatedAt: z.date().nullable(),
    }),
});

export type LessonAndContent = z.infer<typeof LessonAndContentSchema>;

export const UpdateLessonReleaseBodySchema = z.strictObject({
    availableFrom: nullableISOStringOrDateSchema(),
});

// One row of lesson_release
export const LessonReleaseSchema = z.strictObject({
    classId: z.number().int(),
    lessonId: z.number().int(),
    availableFrom: z.date().nullable(),
});

export type LessonReleaseInput = z.input<typeof LessonReleaseSchema>;
export type LessonRelease = z.output<typeof LessonReleaseSchema>;
