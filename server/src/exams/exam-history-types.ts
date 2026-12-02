import { z } from "zod";
import { CourseSchema } from "../courses/course-types";
import { LessonSchema } from "../lessons/lesson-types";
import { ExamChoiceSchema, ExamQuestionSchema, ExamSummarySchema } from "./exam-types";

// one attempt of one student. userId is there so the same shape serves the admin
export const ExamAttemptSchema = z.strictObject({
    id: z.number().int(),
    examId: z.number().int(),
    examVersion: z.number().int(), // the MCQ of a lesson can have several versions
    userId: z.number().int(),
    score: z.number(), // decimal: partial points
    maxScore: z.number().int(),
    passed: z.boolean(), // frozen at submission time
    submittedAt: z.date(),
});
export type ExamAttempt = z.infer<typeof ExamAttemptSchema>;

// the lessons and courses reuse the existing schemas (only the fields we need)
export const LessonExamHistorySchema = LessonSchema.pick({
    id: true,
    title: true,
    position: true,
}).extend({
    attempts: z.array(ExamAttemptSchema), // newest first
});
export type LessonExamHistory = z.infer<typeof LessonExamHistorySchema>;

export const CourseExamHistorySchema = CourseSchema.pick({
    id: true,
    title: true,
}).extend({
    lessons: z.array(LessonExamHistorySchema), // in the order of the course
});
export type CourseExamHistory = z.infer<typeof CourseExamHistorySchema>;

// GET /api/me/exam-history and GET /api/users/:userId/exam-history.
// Only the courses and lessons where the student has at least one attempt.
export const ExamHistorySchema = z.strictObject({
    userId: z.number().int(),
    courses: z.array(CourseExamHistorySchema),
});
export type ExamHistory = z.infer<typeof ExamHistorySchema>;

// optional filters of the history
export type ExamHistoryFilter = { courseId: number | null; lessonId: number | null };

// one line of the SQL query, before grouping
export type ExamAttemptLine = {
    course: { id: number; title: string };
    lesson: { id: number; title: string; position: number };
    attempt: ExamAttempt;
};

// GET /api/exam-attempts/:attemptId (admin): what the student ticked, question by question
export const AttemptChoiceSchema = ExamChoiceSchema.extend({
    selected: z.boolean(), // ticked by the student
});

export const AttemptQuestionSchema = ExamQuestionSchema.extend({
    choices: z.array(AttemptChoiceSchema),
});
export type AttemptQuestion = z.infer<typeof AttemptQuestionSchema>;

export const ExamAttemptDetailSchema = z.strictObject({
    attempt: ExamAttemptSchema,
    course: CourseSchema.pick({ id: true, title: true }),
    lesson: LessonSchema.pick({ id: true, title: true }),
    exam: ExamSummarySchema.pick({ examId: true, title: true, version: true, passThreshold: true }),
    // false = no ticked choice saved: attempt made before answers were recorded, or nothing ticked
    answersRecorded: z.boolean(),
    questions: z.array(AttemptQuestionSchema),
});
export type ExamAttemptDetail = z.infer<typeof ExamAttemptDetailSchema>;
