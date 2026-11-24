import type { ExamResult } from "../exams/exam-types";
import type {
    ExamResultNotification,
    LessonAvailableNotification,
    ReleasedLessonRecipient,
} from "./notification-types";

// the correct answers are never in an exam result, so nothing secret leaves here
export function toExamResultNotification(
    result: ExamResult,
): ExamResultNotification {
    return {
        type: result.passed ? "exam.passed" : "exam.failed",
        examId: result.examId,
        score: result.score,
        maxScore: result.maxScore,
        passThreshold: result.passThreshold,
    };
}

export function toLessonAvailableNotification(
    recipient: ReleasedLessonRecipient,
): LessonAvailableNotification {
    return {
        type: "lesson.available",
        lessonId: recipient.lessonId,
        courseId: recipient.courseId,
        title: recipient.title,
    };
}
