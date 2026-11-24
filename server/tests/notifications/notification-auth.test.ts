import { describe, it, expect } from "vitest";
import { MAX_TOKEN_LENGTH } from "../../src/notifications/notification-constants";
import {
    readAuthToken,
    toNotificationUser,
} from "../../src/notifications/notification-auth";
import { Role } from "../../src/users/user-types";

describe("readAuthToken", () => {
    it("should return the token of a valid auth message", () => {
        // Act
        const token = readAuthToken(
            JSON.stringify({ type: "auth", token: "abc" }),
        );

        // Assert
        expect(token).toBe("abc");
    });

    it.each([
        ["not JSON", "hello"],
        ["JSON null", "null"],
        ["a JSON string", JSON.stringify("abc")],
        ["a wrong type", JSON.stringify({ type: "login", token: "abc" })],
        ["no token", JSON.stringify({ type: "auth" })],
        [
            "a token that is not a string",
            JSON.stringify({ type: "auth", token: 42 }),
        ],
        ["an empty token", JSON.stringify({ type: "auth", token: "" })],
        [
            "a token too long",
            JSON.stringify({
                type: "auth",
                token: "a".repeat(MAX_TOKEN_LENGTH + 1),
            }),
        ],
    ])("should return null for %s", (_name, raw) => {
        // Act & Assert
        expect(readAuthToken(raw)).toBeNull();
    });
});

describe("toNotificationUser", () => {
    const STUDENT_TOKEN = {
        sub: "5",
        role: Role.Student,
        mustChangePassword: false,
        exp: 1_900_000_000, // seconds
    };

    it("should return the student id and the expiry in milliseconds", () => {
        // Act
        const user = toNotificationUser(STUDENT_TOKEN);

        // Assert
        expect(user).toEqual({ userId: 5, expiresAt: 1_900_000_000_000 });
    });

    it("should refuse an admin", () => {
        // Act & Assert
        expect(
            toNotificationUser({ ...STUDENT_TOKEN, role: Role.Admin }),
        ).toBeNull();
    });

    it("should refuse a student who must still change their password", () => {
        // Act & Assert
        expect(
            toNotificationUser({ ...STUDENT_TOKEN, mustChangePassword: true }),
        ).toBeNull();
    });

    it("should refuse a token without expiry date", () => {
        // Arrange: a token signed without expiresIn has no exp
        const { exp: _exp, ...withoutExp } = STUDENT_TOKEN;

        // Act & Assert
        expect(
            toNotificationUser(withoutExp as typeof STUDENT_TOKEN),
        ).toBeNull();
    });

    it.each([["abc"], ["0"], ["1.5"]])(
        "should refuse a token whose sub is %s",
        (sub) => {
            // Act & Assert
            expect(toNotificationUser({ ...STUDENT_TOKEN, sub })).toBeNull();
        },
    );
});
