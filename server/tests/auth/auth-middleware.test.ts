import { describe, it, expect } from "vitest";
import type { FastifyRequest } from "fastify";
import {
    requireRole,
    authenticate,
    requirePasswordChanged,
} from "../../src/auth/auth-middleware";
import { Role } from "../../src/users/user-types";
import { ErrorCode } from "../../src/errors/error-code";
import Fastify from "fastify";

const SECRET = "abcdefghijklmnopqrstuvwxyz1234567890";
let app: ReturnType<typeof Fastify>;

function requestWithRole(role: Role): FastifyRequest {
    return { user: { role } } as FastifyRequest;
}

describe("requireRole", () => {
    it("should let the request pass when the role is allowed", async () => {
        const hook = requireRole(Role.Admin);

        await expect(
            hook(requestWithRole(Role.Admin)),
        ).resolves.toBeUndefined();
    });

    it("should throw Forbidden when the role is not allowed", async () => {
        const hook = requireRole(Role.Admin);

        await expect(hook(requestWithRole(Role.Student))).rejects.toMatchObject(
            {
                code: ErrorCode.Forbidden,
            },
        );
    });

    it("should let the request pass when the role is one of several allowed roles", async () => {
        const hook = requireRole(Role.Admin, Role.Student);

        await expect(
            hook(requestWithRole(Role.Student)),
        ).resolves.toBeUndefined();
    });
});

describe("authenticate", () => {
    it("should throw Unauthorized when jwtVerify fails", async () => {
        const request = {
            jwtVerify: async () => {
                throw new Error("bad token");
            },
        } as unknown as FastifyRequest;

        await expect(authenticate(request)).rejects.toMatchObject({
            code: ErrorCode.Unauthorized,
        });
    });

    it("should keep the original error as the cause when jwtVerify fails", async () => {
        // Arrange
        const originalError = new Error("bad token");
        const request = {
            jwtVerify: async () => {
                throw originalError;
            },
        } as unknown as FastifyRequest;

        // Act & Assert
        await expect(authenticate(request)).rejects.toMatchObject({
            code: ErrorCode.Unauthorized,
            cause: originalError,
        });
    });

    it("should resolve when jwtVerify succeeds", async () => {
        // Arrange
        const request = {
            jwtVerify: async () => {},
        } as unknown as FastifyRequest;

        // Act & Assert
        await expect(authenticate(request)).resolves.toBeUndefined();
    });
});

describe("requirePasswordChanged", () => {
    it("should throw PASSWORD_CHANGE_REQUIRED when mustChangePassword is true", async () => {
        const request = {
            user: { mustChangePassword: true },
        } as FastifyRequest;

        await expect(requirePasswordChanged(request)).rejects.toMatchObject({
            code: ErrorCode.PasswordChangeRequired,
        });
    });

    it("should let the request pass when mustChangePassword is false", async () => {
        const request = {
            user: { mustChangePassword: false },
        } as FastifyRequest;

        await expect(requirePasswordChanged(request)).resolves.toBeUndefined();
    });
});
