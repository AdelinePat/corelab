
import { z } from "zod";

// ---------------------------------------------------------------------
// Shared progress values
// ---------------------------------------------------------------------

export const ProgressCountSchema = z.strictObject({
    passed: z.number().int().min(0),
    total: z.number().int().min(0),
    percent: z.number().int().min(0).max(100).nullable(),
});

export type ProgressCount = z.infer<typeof ProgressCountSchema>;

// ---------------------------------------------------------------------
// Lesson progress
// ---------------------------------------------------------------------

export const LatestAttemptSchema = z.strictObject({
    score: z.number(),
    passed: z.boolean(),
    submittedAt: z.date(),
});

export type LatestAttempt = z.infer<typeof LatestAttemptSchema>;

// passed: lesson with an exam = a passed attempt on any version,
//         lesson without exam = marked as read (readAt not null)
export const LessonProgressSchema = z.strictObject({
    lessonId: z.number().int(),
    title: z.string(),
    position: z.number().int(),
    hasExam: z.boolean(),
    passed: z.boolean(),
    readAt: z.date().nullable(), // only for a lesson without exam, null = not read yet
    // points of the CURRENT exam version (= its number of questions), null without exam.
    // To show "5.5/10" instead of "5.5".
    maxScore: z.number().int().nullable(),
    attemptCount: z.number().int().min(0),
    bestScore: z.number().nullable(),
    latestAttempt: LatestAttemptSchema.nullable(),
});

export type LessonProgress = z.infer<typeof LessonProgressSchema>;

// ---------------------------------------------------------------------
// Course progress
// ---------------------------------------------------------------------

export const CourseProgressSummarySchema = ProgressCountSchema.extend({
    courseId: z.number().int(),
    title: z.string(),
});

export type CourseProgressSummary =
    z.infer<typeof CourseProgressSummarySchema>;

export const CourseProgressSchema = CourseProgressSummarySchema.extend({
    lessons: z.array(LessonProgressSchema),
});

export type CourseProgress = z.infer<typeof CourseProgressSchema>;

// ---------------------------------------------------------------------
// Student progress
// ---------------------------------------------------------------------

export const StudentProgressSummarySchema = z.strictObject({
    userId: z.number().int(),
    firstname: z.string(),
    lastname: z.string(),
    courses: z.array(CourseProgressSummarySchema),
});

export type StudentProgressSummary =
    z.infer<typeof StudentProgressSummarySchema>;

export const StudentProgressSchema = z.strictObject({
    userId: z.number().int(),
    firstname: z.string(),
    lastname: z.string(),
    classId: z.number().int().nullable(),
    courses: z.array(CourseProgressSchema),
});

export type StudentProgress = z.infer<typeof StudentProgressSchema>;

// ---------------------------------------------------------------------
// Class progress
// ---------------------------------------------------------------------

export const ClassProgressSchema = z.strictObject({
    classId: z.number().int(),
    className: z.string(),
    students: z.array(StudentProgressSummarySchema),
});

export type ClassProgress = z.infer<typeof ClassProgressSchema>;

// ---------------------------------------------------------------------
// Repository types (not API response schemas)
// ---------------------------------------------------------------------

export const StudentCourseCountsSchema = z.strictObject({
    userId: z.number().int(),
    firstname: z.string(),
    lastname: z.string(),
    courseId: z.number().int().nullable(),
    courseTitle: z.string().nullable(),
    passed: z.number().int(),
    total: z.number().int(),
});

export type StudentCourseCounts =
    z.infer<typeof StudentCourseCountsSchema>;

export const CourseLessonProgressSchema = z.strictObject({
    courseId: z.number().int(),
    lesson: LessonProgressSchema,
});

export type CourseLessonProgress =
    z.infer<typeof CourseLessonProgressSchema>;
