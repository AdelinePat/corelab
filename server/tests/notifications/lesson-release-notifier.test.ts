import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import {
    notifyReleasedLessons,
    startLessonReleaseNotifier,
} from "../../src/notifications/lesson-release-notifier";
import { findStudentsOfReleasedLessons } from "../../src/notifications/notification-repository";
import { NotificationHub } from "../../src/notifications/notification-hub";
import { emailNotification } from "../../src/notifications/notification-email";
import { FakeMailer } from "../helpers/fake-mailer";

// fake version of the function that talks to the database
vi.mock("../../src/notifications/notification-repository", () => ({
    findStudentsOfReleasedLessons: vi.fn(),
}));
vi.mock("../../src/notifications/notification-email", () => ({
    emailNotification: vi.fn(),
}));

const fakePool = {} as Pool;
const FROM = new Date("2026-12-01T08:59:00.000Z");
const TO = new Date("2026-12-01T09:00:00.000Z");

describe("notifyReleasedLessons", () => {
    let hub: NotificationHub;

    beforeEach(() => {
        vi.clearAllMocks();
        hub = new NotificationHub();
    });

    it("should send a lesson.available message to each student found", async () => {
        // Arrange
        vi.mocked(findStudentsOfReleasedLessons).mockResolvedValue([
            { userId: 5, lessonId: 13, courseId: 3, title: "PHP 2" },
            { userId: 6, lessonId: 13, courseId: 3, title: "PHP 2" },
        ]);
        const sendSpy = vi.spyOn(hub, "sendToUser");

        // Act
        await notifyReleasedLessons(fakePool, hub, FROM, TO);

        // Assert
        expect(findStudentsOfReleasedLessons).toHaveBeenCalledWith(fakePool, FROM, TO);
        expect(sendSpy).toHaveBeenCalledTimes(2);
        expect(sendSpy).toHaveBeenCalledWith(5, {
            type: "lesson.available",
            lessonId: 13,
            courseId: 3,
            title: "PHP 2",
        });
        expect(sendSpy).toHaveBeenCalledWith(6, expect.anything());
    });

    it("should count only the messages really sent (connected students)", async () => {
        // Arrange
        vi.mocked(findStudentsOfReleasedLessons).mockResolvedValue([
            { userId: 5, lessonId: 13, courseId: 3, title: "PHP 2" },
            { userId: 6, lessonId: 13, courseId: 3, title: "PHP 2" },
        ]);
        hub.add(5, { readyState: 1, send: vi.fn(), close: vi.fn() }); // only 5 is connected

        // Act
        const sent = await notifyReleasedLessons(fakePool, hub, FROM, TO);

        // Assert
        expect(sent).toBe(1);
    });

    it("should also email every student, connected or not, when a mailer is given", async () => {
        // Arrange
        vi.mocked(findStudentsOfReleasedLessons).mockResolvedValue([
            { userId: 5, lessonId: 13, courseId: 3, title: "PHP 2" },
            { userId: 6, lessonId: 13, courseId: 3, title: "PHP 2" },
        ]);
        const mail = new FakeMailer().context();

        // Act
        await notifyReleasedLessons(fakePool, hub, FROM, TO, mail);

        // Assert
        expect(emailNotification).toHaveBeenCalledTimes(2);
        expect(emailNotification).toHaveBeenCalledWith(fakePool, mail, 5, {
            type: "lesson.available",
            lessonId: 13,
            courseId: 3,
            title: "PHP 2",
        });
        expect(emailNotification).toHaveBeenCalledWith(fakePool, mail, 6, expect.anything());
    });

    it("should send no email without a mailer", async () => {
        // Arrange
        vi.mocked(findStudentsOfReleasedLessons).mockResolvedValue([
            { userId: 5, lessonId: 13, courseId: 3, title: "PHP 2" },
        ]);

        // Act
        await notifyReleasedLessons(fakePool, hub, FROM, TO);

        // Assert
        expect(emailNotification).not.toHaveBeenCalled();
    });

    it("should send nothing when no lesson opened", async () => {
        // Arrange
        vi.mocked(findStudentsOfReleasedLessons).mockResolvedValue([]);

        // Act
        const sent = await notifyReleasedLessons(fakePool, hub, FROM, TO);

        // Assert
        expect(sent).toBe(0);
    });
});

describe("startLessonReleaseNotifier", () => {
    const START = new Date("2026-12-01T09:00:00.000Z");
    const INTERVAL = 60_000;
    let hub: NotificationHub;

    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();
        vi.setSystemTime(START);
        hub = new NotificationHub();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("should check the minute that just passed, then the next one", async () => {
        // Arrange
        vi.mocked(findStudentsOfReleasedLessons).mockResolvedValue([]);
        const stop = startLessonReleaseNotifier(fakePool, hub, INTERVAL);

        // Act
        await vi.advanceTimersByTimeAsync(INTERVAL);
        await vi.advanceTimersByTimeAsync(INTERVAL);
        stop();

        // Assert: the windows follow each other, nothing is missed or checked twice
        const oneMinuteLater = new Date(START.getTime() + INTERVAL);
        const twoMinutesLater = new Date(START.getTime() + 2 * INTERVAL);
        expect(findStudentsOfReleasedLessons).toHaveBeenNthCalledWith(
            1,
            fakePool,
            START,
            oneMinuteLater,
        );
        expect(findStudentsOfReleasedLessons).toHaveBeenNthCalledWith(
            2,
            fakePool,
            oneMinuteLater,
            twoMinutesLater,
        );
    });

    it("should check the same window again after a failure", async () => {
        // Arrange
        vi.mocked(findStudentsOfReleasedLessons)
            .mockRejectedValueOnce(new Error("database down"))
            .mockResolvedValue([]);
        vi.spyOn(console, "error").mockImplementation(() => {}); // keep the test output clean
        const stop = startLessonReleaseNotifier(fakePool, hub, INTERVAL);

        // Act
        await vi.advanceTimersByTimeAsync(INTERVAL);
        await vi.advanceTimersByTimeAsync(INTERVAL);
        stop();

        // Assert: the second check still starts at START, the failed minute is not lost
        expect(findStudentsOfReleasedLessons).toHaveBeenNthCalledWith(
            2,
            fakePool,
            START,
            new Date(START.getTime() + 2 * INTERVAL),
        );
    });

    it("should not check anything once stopped", async () => {
        // Arrange
        const stop = startLessonReleaseNotifier(fakePool, hub, INTERVAL);

        // Act
        stop();
        await vi.advanceTimersByTimeAsync(5 * INTERVAL);

        // Assert
        expect(findStudentsOfReleasedLessons).not.toHaveBeenCalled();
    });
});
