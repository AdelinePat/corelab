import { describe, it, expect, vi, beforeEach } from "vitest";
import { NotificationHub } from "../../src/notifications/notification-hub";
import type {
    Notification,
    NotificationSocket,
} from "../../src/notifications/notification-types";

// a fake socket: we only look at what was sent
function fakeSocket(readyState = 1) {
    return {
        readyState,
        send: vi.fn(),
        close: vi.fn(),
    } satisfies NotificationSocket;
}

const NOTIFICATION: Notification = {
    type: "lesson.available",
    lessonId: 13,
    courseId: 3,
    title: "PHP 2",
};

describe("NotificationHub", () => {
    let hub: NotificationHub;

    beforeEach(() => {
        hub = new NotificationHub();
    });

    it("should send the notification as JSON to the connected student", () => {
        // Arrange
        const socket = fakeSocket();
        hub.add(5, socket);

        // Act
        const sent = hub.sendToUser(5, NOTIFICATION);

        // Assert
        expect(sent).toBe(1);
        expect(socket.send).toHaveBeenCalledWith(JSON.stringify(NOTIFICATION));
    });

    it("should send to every socket of the student (several tabs)", () => {
        // Arrange
        const tab1 = fakeSocket();
        const tab2 = fakeSocket();
        hub.add(5, tab1);
        hub.add(5, tab2);

        // Act
        const sent = hub.sendToUser(5, NOTIFICATION);

        // Assert
        expect(sent).toBe(2);
        expect(tab1.send).toHaveBeenCalledOnce();
        expect(tab2.send).toHaveBeenCalledOnce();
    });

    it("should never send to another student", () => {
        // Arrange
        const otherStudent = fakeSocket();
        hub.add(6, otherStudent);

        // Act
        const sent = hub.sendToUser(5, NOTIFICATION);

        // Assert
        expect(sent).toBe(0);
        expect(otherStudent.send).not.toHaveBeenCalled();
    });

    it("should skip a socket that is not open anymore", () => {
        // Arrange
        const closing = fakeSocket(2); // 2 = CLOSING
        hub.add(5, closing);

        // Act
        const sent = hub.sendToUser(5, NOTIFICATION);

        // Assert
        expect(sent).toBe(0);
        expect(closing.send).not.toHaveBeenCalled();
    });

    it("should keep sending to the other sockets when one of them throws", () => {
        // Arrange
        const broken = fakeSocket();
        broken.send.mockImplementation(() => {
            throw new Error("socket broken");
        });
        const working = fakeSocket();
        hub.add(5, broken);
        hub.add(5, working);
        vi.spyOn(console, "error").mockImplementation(() => {}); // keep the test output clean

        // Act
        const sent = hub.sendToUser(5, NOTIFICATION);

        // Assert
        expect(sent).toBe(1);
        expect(working.send).toHaveBeenCalledOnce();
    });

    it("should stop sending to a socket once it is removed", () => {
        // Arrange
        const socket = fakeSocket();
        hub.add(5, socket);
        hub.remove(5, socket);

        // Act
        const sent = hub.sendToUser(5, NOTIFICATION);

        // Assert
        expect(sent).toBe(0);
        expect(hub.connectedCount(5)).toBe(0);
    });

    it("should keep the other sockets of the student when one is removed", () => {
        // Arrange
        const tab1 = fakeSocket();
        const tab2 = fakeSocket();
        hub.add(5, tab1);
        hub.add(5, tab2);

        // Act
        hub.remove(5, tab1);

        // Assert
        expect(hub.connectedCount(5)).toBe(1);
    });

    it("should do nothing when removing a socket that was never added", () => {
        // Act & Assert
        expect(() => hub.remove(5, fakeSocket())).not.toThrow();
    });
});
