import { describe, it, expect } from "vitest";
import {
    groupExamHistory,
    markSelectedChoices,
} from "../../src/exams/exam-history-mapper";
import type { ExamAttempt, ExamAttemptLine } from "../../src/exams/exam-history-types";

function attempt(id: number, examId = 1): ExamAttempt {
    return {
        id,
        examId,
        examVersion: 1,
        userId: 7,
        score: 1.5,
        maxScore: 2,
        passed: false,
        submittedAt: new Date("2030-01-01T10:00:00Z"),
    };
}

function line(courseId: number, lessonId: number, attemptId: number): ExamAttemptLine {
    return {
        course: { id: courseId, title: `Course ${courseId}` },
        lesson: { id: lessonId, title: `Lesson ${lessonId}`, position: lessonId },
        attempt: attempt(attemptId),
    };
}

describe("groupExamHistory", () => {
    it("should group the attempts by course then by lesson, keeping the order", () => {
        // Arrange: already sorted like the SQL query (course, lesson, newest first)
        const lines = [line(1, 10, 3), line(1, 10, 1), line(1, 11, 2), line(2, 20, 4)];

        // Act
        const courses = groupExamHistory(lines);

        // Assert
        expect(courses.map((course) => course.id)).toEqual([1, 2]);
        expect(courses[0].lessons.map((lesson) => lesson.id)).toEqual([10, 11]);
        expect(courses[0].lessons[0].attempts.map((a) => a.id)).toEqual([3, 1]);
        expect(courses[1]).toEqual({
            id: 2,
            title: "Course 2",
            lessons: [{ id: 20, title: "Lesson 20", position: 20, attempts: [attempt(4)] }],
        });
    });

    it("should give an empty list when there is no attempt", () => {
        expect(groupExamHistory([])).toEqual([]);
    });
});

describe("markSelectedChoices", () => {
    it("should mark the choices ticked by the student, and keep the right answers", () => {
        // Arrange
        const questions = [
            {
                questionId: 1,
                prompt: "What is PHP?",
                choices: [
                    { choiceId: 10, label: "A language", isCorrect: true },
                    { choiceId: 11, label: "A database", isCorrect: false },
                ],
            },
        ];

        // Act
        const result = markSelectedChoices(questions, new Set([11]));

        // Assert
        expect(result[0].choices).toEqual([
            { choiceId: 10, label: "A language", isCorrect: true, selected: false },
            { choiceId: 11, label: "A database", isCorrect: false, selected: true },
        ]);
    });
});
