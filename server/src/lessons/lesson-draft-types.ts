import { z } from "zod";
import { lessonContentRequestSchema } from "./lesson-types";

// The work in progress of an admin on the content of a lesson (one draft per lesson).
// Students never see it: they keep reading the published content until "Publish".
export const LessonDraftSchema = z.strictObject({
    schemaVersion: z.number().int(),
    // updatedAt of the published content the draft started from (null: nothing was published yet).
    // Sent back with "Publish", so that the server still refuses to erase someone else's changes.
    baseUpdatedAt: z.date().nullable(),
    updatedAt: z.date(), // last autosave
    // may be unfinished (an empty paragraph being typed…): only its shape is checked,
    // the strict checks happen at publish time
    blocks: z.array(z.unknown()),
});
export type LessonDraft = z.infer<typeof LessonDraftSchema>;

// what is stored in the lesson_drafts collection
export type StoredLessonDraft = LessonDraft & { lessonId: number };

// what the editor sends at each autosave
export const SaveLessonDraftBodySchema = z.strictObject({
    schemaVersion: z.coerce.number().int().min(1),
    baseUpdatedAt: z.iso.datetime().nullable(),
    blocks: lessonContentRequestSchema,
});
export type SaveLessonDraftBody = z.infer<typeof SaveLessonDraftBodySchema>;
