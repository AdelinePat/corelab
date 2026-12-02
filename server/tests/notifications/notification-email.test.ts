import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "mysql2/promise";
import { buildNotificationEmail, emailNotification } from "../../src/notifications/notification-email";
import { findUserById } from "../../src/users/user-repository";
import { NO_MAIL } from "../../src/mail/mailer";
import { Role } from "../../src/users/user-types";
import type { Notification } from "../../src/notifications/notification-types";
import { FakeMailer, TEST_APP_BASE_URL } from "../helpers/fake-mailer";

vi.mock("../../src/users/user-repository", () => ({
    findUserById: vi.fn(),
}));

const pool = {} as Pool;
const LESSON: Notification = { type: "lesson.available", lessonId: 13, courseId: 3, title: "PHP 2" };
const PASSED: Notification = { type: "exam.passed", examId: 8, score: 2, maxScore: 2, passThreshold: 2 };
const FAILED: Notification = { type: "exam.failed", examId: 8, score: 1, maxScore: 2, passThreshold: 2 };

describe("buildNotificationEmail", () => {
    it("should announce a new lesson with a link to it", () => {
        const email = buildNotificationEmail("Ada", LESSON, "https://app.test");

        expect(email.subject).toBe("New lesson available: PHP 2");
        expect(email.text).toContain("Hello Ada");
        expect(email.text).toContain("https://app.test/courses/3/lessons/13");
        expect(email.html).toContain('href="https://app.test/courses/3/lessons/13"');
    });

    it("should give the score of a passed MCQ with a link to the grades", () => {
        const email = buildNotificationEmail("Ada", PASSED, "https://app.test");

        expect(email.subject).toBe("MCQ passed: 2/2");
        expect(email.text).toContain("https://app.test/grades");
    });

    it("should give the score and the threshold of a failed MCQ", () => {
        const email = buildNotificationEmail("Ada", FAILED, "https://app.test");

        expect(email.subject).toBe("MCQ result: 1/2");
        expect(email.text).toContain("2 are needed to pass");
    });

    it("should escape what comes from the data in the HTML", () => {
        const email = buildNotificationEmail("<b>Ada</b>", { ...LESSON, title: "<script>x</script>" }, "https://app.test");

        expect(email.html).not.toContain("<script>");
        expect(email.html).toContain("&lt;b&gt;Ada&lt;/b&gt;");
    });
});

describe("emailNotification", () => {
    let mailer: FakeMailer;

    beforeEach(() => {
        vi.resetAllMocks();
        vi.spyOn(console, "error").mockImplementation(() => {});
        mailer = new FakeMailer();
        vi.mocked(findUserById).mockResolvedValue({
            id: 5,
            firstname: "Ada",
            lastname: "Lovelace",
            email: "ada@example.com",
            role: Role.Student,
            passwordChangedAt: new Date(),
        });
    });

    it("should email the notification to the user", async () => {
        // Act
        const sent = await emailNotification(pool, mailer.context(), 5, LESSON);

        // Assert
        expect(sent).toBe(true);
        expect(mailer.sent).toHaveLength(1);
        expect(mailer.sent[0].to).toBe("ada@example.com");
        expect(mailer.sent[0].text).toContain(`${TEST_APP_BASE_URL}/courses/3/lessons/13`);
    });

    it("should answer false, without throwing, when the mail server fails", async () => {
        // Arrange
        mailer.failWith();

        // Act & Assert
        await expect(emailNotification(pool, mailer.context(), 5, LESSON)).resolves.toBe(false);
    });

    it("should send nothing to a user who no longer exists", async () => {
        // Arrange
        vi.mocked(findUserById).mockResolvedValue(null);

        // Act & Assert
        expect(await emailNotification(pool, mailer.context(), 5, LESSON)).toBe(false);
        expect(mailer.sent).toHaveLength(0);
    });

    it("should do nothing when the app has no mailer", async () => {
        expect(await emailNotification(pool, NO_MAIL, 5, LESSON)).toBe(false);
        expect(findUserById).not.toHaveBeenCalled();
    });
});
