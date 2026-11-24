import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import { Role } from "../../src/users/user-types";
import { notificationHub } from "../../src/notifications/notification-hub";
import { CLOSE_UNAUTHORIZED } from "../../src/notifications/notification-auth";

const CONFIG = {
    server: { host: "localhost", port: 1000 },
    jwt: {
        secret: "abcdefghijklmnopqrstuvwxyz1234567890",
    },
    mysql: {
        host: "host",
        database: "mysql-db",
        user: "mysql-user",
        password: "mysql-password",
    },
    mongo: {
        host: "host",
        database: "mongo-db",
        user: "mongo-user",
        password: "mongo-password",
    },
};

type TestSocket = Awaited<ReturnType<ReturnType<typeof buildApp>["injectWS"]>>;

// the next message the client receives, as an object
function nextMessage(ws: TestSocket): Promise<unknown> {
    return new Promise((resolve) => {
        ws.once("message", (data) => resolve(JSON.parse(String(data))));
    });
}

// the close code the client receives
function closeCode(ws: TestSocket): Promise<number> {
    return new Promise((resolve) => {
        ws.once("close", (code) => resolve(code));
    });
}

describe("GET /api/ws/notifications", () => {
    let app: ReturnType<typeof buildApp>;

    function token(
        role: Role,
        mustChangePassword = false,
        sub = "5",
    ): string {
        // same lifetime as a real access token: the socket refuses a token without expiry
        return app.jwt.sign({ sub, role, mustChangePassword }, { expiresIn: "15m" });
    }

    beforeEach(async () => {
        app = buildApp({} as Pool, {} as Db, CONFIG, false);
        await app.ready();
    });

    afterEach(async () => {
        await app.close();
    });

    it("should answer auth.ok then deliver the notifications of the student", async () => {
        // Arrange
        const ws = await app.injectWS("/api/ws/notifications");
        const authAnswer = nextMessage(ws);

        // Act
        ws.send(JSON.stringify({ type: "auth", token: token(Role.Student) }));

        // Assert
        expect(await authAnswer).toEqual({ type: "auth.ok" });

        const notification = nextMessage(ws);
        notificationHub.sendToUser(5, {
            type: "lesson.available",
            lessonId: 13,
            courseId: 3,
            title: "PHP 2",
        });
        expect(await notification).toEqual({
            type: "lesson.available",
            lessonId: 13,
            courseId: 3,
            title: "PHP 2",
        });
        ws.terminate();
    });

    // user 8 is used only here, so the other tests cannot change the count
    it.each([
        ["a message that is not JSON", () => "hello"],
        ["a wrong token", () => JSON.stringify({ type: "auth", token: "not-a-jwt" })],
        [
            "an admin token",
            () => JSON.stringify({ type: "auth", token: token(Role.Admin, false, "8") }),
        ],
        [
            "a student who must change their password",
            () =>
                JSON.stringify({
                    type: "auth",
                    token: token(Role.Student, true, "8"),
                }),
        ],
    ])("should close the socket with 4401 for %s", async (_name, message) => {
        // Arrange
        const ws = await app.injectWS("/api/ws/notifications");
        const closed = closeCode(ws);

        // Act
        ws.send(message());

        // Assert
        expect(await closed).toBe(CLOSE_UNAUTHORIZED);
        expect(notificationHub.connectedCount(8)).toBe(0);
    });

    it("should forget the student once the socket is closed", async () => {
        // Arrange
        const ws = await app.injectWS("/api/ws/notifications");
        const authAnswer = nextMessage(ws);
        ws.send(JSON.stringify({ type: "auth", token: token(Role.Student, false, "7") }));
        await authAnswer;
        expect(notificationHub.connectedCount(7)).toBe(1);

        // Act
        ws.terminate();

        // Assert: the server sees the close a moment later
        await vi.waitFor(() => expect(notificationHub.connectedCount(7)).toBe(0));
    });
});
