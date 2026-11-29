import { z } from "zod";
import { MAX_TOKEN_LENGTH } from "./notification-constants";

// what the client sends first: { "type": "auth", "token": "..." }
export const AuthMessageSchema = z.strictObject({
    type: z.literal("auth"),
    token: z.string().min(1).max(MAX_TOKEN_LENGTH),
});
export type AuthMessage = z.infer<typeof AuthMessageSchema>;

// RAM-21: result of an exam the student just submitted
export const ExamResultNotificationSchema = z.strictObject({
    type: z.enum(["exam.passed", "exam.failed"]),
    examId: z.number().int(),
    score: z.number(),
    maxScore: z.number(),
    passThreshold: z.number().int(),
});
export type ExamResultNotification = z.infer<typeof ExamResultNotificationSchema>;

// RAM-22: a scheduled lesson has just opened for the student's class
export const LessonAvailableNotificationSchema = z.strictObject({
    type: z.literal("lesson.available"),
    lessonId: z.number().int(),
    courseId: z.number().int(),
    title: z.string(),
});
export type LessonAvailableNotification = z.infer<typeof LessonAvailableNotificationSchema>;

export const NotificationSchema = z.discriminatedUnion("type", [
    ExamResultNotificationSchema,
    LessonAvailableNotificationSchema,
]);
export type Notification = z.infer<typeof NotificationSchema>;

// one row of the release query: one student to warn about one lesson
export const ReleasedLessonRecipientSchema = z.strictObject({
    userId: z.number().int(),
    lessonId: z.number().int(),
    courseId: z.number().int(),
    title: z.string(),
});
export type ReleasedLessonRecipient = z.infer<typeof ReleasedLessonRecipientSchema>;