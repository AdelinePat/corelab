import { describe, it, expect } from "vitest";
import {
    toExamResultNotification,
    toLessonAvailableNotification,
} from "../../src/notifications/notification-messages";

describe("toExamResultNotification", () => {
    const RESULT = {
        attemptId: 42,
        examId: 8,
        score: 750,
        maxScore: 1000,
        passThreshold: 700,
        passed: true,
    };

    it("should build an exam.passed message when the exam is passed", () => {
        // Act & Assert
        expect(toExamResultNotification(RESULT)).toEqual({
            type: "exam.passed",
            examId: 8,
            score: 750,
            maxScore: 1000,
            passThreshold: 700,
        });
    });

    it("should build an exam.failed message when the exam is failed", () => {
        // Act
        const message = toExamResultNotification({
            ...RESULT,
            score: 400,
            passed: false,
        });

        // Assert
        expect(message.type).toBe("exam.failed");
        expect(message.score).toBe(400);
    });
});

describe("toLessonAvailableNotification", () => {
    it("should keep the lesson and not leak the user id", () => {
        // Act
        const message = toLessonAvailableNotification({
            userId: 5,
            lessonId: 13,
            courseId: 3,
            title: "PHP 2",
        });

        // Assert
        expect(message).toEqual({
            type: "lesson.available",
            lessonId: 13,
            courseId: 3,
            title: "PHP 2",
        });
    });
});
