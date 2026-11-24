import { z } from "zod";
import { MAX_PASS_THRESHOLD } from "./exam-types";
import { SubmittedAnswerSchema } from "./exam-types";
import { bufferSchema } from "../api-documentation/route-schemas";

const PositiveIdSchema = z.coerce.number().int().min(1);

const PassThresholdSchema = z.preprocess((value) => {
    return typeof value === "string" && value.trim() === ""
        ? Number.NaN
        : value;
}, z.coerce.number().int().min(0).max(MAX_PASS_THRESHOLD));

export const ImportExamParamsSchema = z.strictObject({
    lessonId: PositiveIdSchema,
});

export const ImportExamBodySchema = z.strictObject({
    title: z.string().min(1).max(255),
    passThreshold: PassThresholdSchema,
    file: bufferSchema(),
});

export const UpdatePassThresholdParamsSchema = z.strictObject({
    examId: PositiveIdSchema,
});

export const UpdatePassThresholdBodySchema = z.strictObject({
    passThreshold: z.number().int().min(0).max(MAX_PASS_THRESHOLD),
});

export const ExamIdParamsSchema = z.strictObject({
    examId: PositiveIdSchema,
});

export const LessonIdParamsSchema = z.strictObject({
    lessonId: PositiveIdSchema,
});

export const SubmitExamParamsSchema = ExamIdParamsSchema;

export const SubmitExamBodySchema = z.strictObject({
    answers: z.array(SubmittedAnswerSchema).max(1000),
});

export type ImportExamParams = z.infer<typeof ImportExamParamsSchema>;
export type ImportExamBody = z.infer<typeof ImportExamBodySchema>;

export type UpdatePassThresholdParams = z.infer<
    typeof UpdatePassThresholdParamsSchema
>;
export type UpdatePassThresholdBody = z.infer<
    typeof UpdatePassThresholdBodySchema
>;

export type ExamIdParams = z.infer<typeof ExamIdParamsSchema>;
export type LessonIdParams = z.infer<typeof LessonIdParamsSchema>;

export type SubmitExamParams = z.infer<typeof SubmitExamParamsSchema>;
export type SubmitExamBody = z.infer<typeof SubmitExamBodySchema>;

// GET /api/exams and GET /api/exams?lessonId=12
export const ListExamsQuerySchema = z.strictObject({
    lessonId: PositiveIdSchema.optional(),
});
export type ListExamsQuery = z.infer<typeof ListExamsQuerySchema>;