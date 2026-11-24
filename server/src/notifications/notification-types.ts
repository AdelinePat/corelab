// ---------------------------------------------------------------------
// Messages sent by the server on GET /api/ws/notifications.
// Every message is a JSON object with a "type", so the front knows
// what it received with a single switch.
// ---------------------------------------------------------------------

// RAM-21: result of an exam the student just submitted
export type ExamResultNotification = {
    type: "exam.passed" | "exam.failed";
    examId: number;
    score: number;
    maxScore: number;
    passThreshold: number;
};

// RAM-22: a scheduled lesson has just opened for the student's class
export type LessonAvailableNotification = {
    type: "lesson.available";
    lessonId: number;
    courseId: number;
    title: string;
};

export type Notification = ExamResultNotification | LessonAvailableNotification;

// one row of the release query: one student to warn about one lesson
export type ReleasedLessonRecipient = {
    userId: number;
    lessonId: number;
    courseId: number;
    title: string;
};

// the part of a WebSocket the hub uses (a real socket, or a fake one in the tests)
export type NotificationSocket = {
    readyState: number;
    send(data: string): void;
    close(code?: number, reason?: string): void;
};
