import { z } from "zod";
export const MAX_PASS_THRESHOLD = 1000;

export const NewChoiceSchema = z.strictObject({
    label: z.string(),
    isCorrect: z.boolean(),
});
export type NewChoice = z.infer<typeof NewChoiceSchema>;

export const NewQuestionSchema = z.strictObject({
    prompt: z.string(),
    choices: z.array(NewChoiceSchema),
});
export type NewQuestion = z.infer<typeof NewQuestionSchema>;

export const ExamSettingsSchema = z.strictObject({
    lessonId: z.number().int(),
    title: z.string(),
    passThreshold: z.number().int().min(0).max(1000),
});
export type ExamSettings = z.infer<typeof ExamSettingsSchema>;

export const NewExamSchema = ExamSettingsSchema.extend({
    questions: z.array(NewQuestionSchema),
});
export type NewExam = z.infer<typeof NewExamSchema>;

export const CreatedExamSchema = z.strictObject({
    examId: z.number().int(),
    lessonId: z.number().int(),
    version: z.number().int(),
    passThreshold: z.number().int().min(0).max(1000),
    // maxScore: z.number().int().min(1).max(1000).nullable(),        // an exam has at least 1 question
});
export type CreatedExam = z.infer<typeof CreatedExamSchema>;

export const ExamSummarySchema = z.strictObject({
    examId: z.number().int(),
    lessonId: z.number().int(),
    version: z.number().int(),
    title: z.string(),
    passThreshold: z.number().int().min(0).max(1000),
    maxScore: z.number().int().min(1).max(1000),        // an exam has at least 1 question
});
export type ExamSummary = z.infer<typeof ExamSummarySchema>;

export const StudentExamChoiceSchema = z.strictObject({
    choiceId: z.number().int(),
    label: z.string(),
});

export type StudentExamChoice = z.infer<typeof StudentExamChoiceSchema>;

export const ExamChoiceSchema = StudentExamChoiceSchema.extend({
    isCorrect: z.boolean(),
});
export type ExamChoice = z.infer<typeof ExamChoiceSchema>;

export const ExamQuestionSchema = z.strictObject({
    questionId: z.number().int(),
    prompt: z.string(),
    choices: z.array(ExamChoiceSchema),
});
export type ExamQuestion = z.infer<typeof ExamQuestionSchema>;

export const StudentExamQuestionSchema = ExamQuestionSchema.extend({
    choices: z.array(StudentExamChoiceSchema),
});
export type StudentExamQuestion = z.infer<typeof StudentExamQuestionSchema>;

export const ExamWithQuestionsSchema = ExamSummarySchema.extend({
    questions: z.array(ExamQuestionSchema),
});
export type ExamWithQuestions = z.infer<typeof ExamWithQuestionsSchema>;

export const StudentExamSchema = ExamSummarySchema.extend({
    questions: z.array(StudentExamQuestionSchema),
});
export type StudentExam = z.infer<typeof StudentExamSchema>;

export const SubmittedAnswerSchema = z.strictObject({
    questionId: z.number().int().min(1),
    // choiceIds: z.array(z.number().int().min(1)).max(100),
    choiceIds: z
        .array(z.number().int().min(1))
        .max(100)
        .refine((choiceIds) => new Set(choiceIds).size === choiceIds.length, {
            message: "Choice IDs must be unique",
        }),
});

export type SubmittedAnswer = z.infer<typeof SubmittedAnswerSchema>;

export const NewExamAttemptSchema = z.strictObject({
    userId: z.number().int(),
    examId: z.number().int(),
    score: z.number(),
    passed: z.boolean(),
});
export type NewExamAttempt = z.infer<typeof NewExamAttemptSchema>;

export const ExamResultSchema = z.strictObject({
    attemptId: z.number().int(),
    examId: z.number().int(),
    score: z.number(),
    maxScore: z.number(),
    passThreshold: z.number().int().min(0).max(1000),
    passed: z.boolean(),
});

export type ExamResult = z.infer<typeof ExamResultSchema>;

// admin list (GET /api/exams): one line per exam version, without the questions
export const ExamListItemSchema = ExamSummarySchema.extend({
    courseId: z.number().int(),
    lessonTitle: z.string(),
    questionCount: z.number().int(),
    isCurrent: z.boolean(), // true for the highest version of its lesson
    createdAt: z.date(),
});
export type ExamListItem = z.infer<typeof ExamListItemSchema>;
