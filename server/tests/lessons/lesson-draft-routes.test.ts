import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp } from "../../src/app";
import {
    discardDraft,
    getLessonDraft,
    saveDraft,
} from "../../src/lessons/lesson-draft-service";
import { LessonDraftNotFoundError } from "../../src/lessons/lesson-draft-error";
import { InvalidLessonContentError, LessonNotFoundError } from "../../src/lessons/lesson-error";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import type { LessonDraft } from "../../src/lessons/lesson-draft-types";

vi.mock("../../src/lessons/lesson-draft-service", () => ({
    getLessonDraft: vi.fn(),
    saveDraft: vi.fn(),
    discardDraft: vi.fn(),
}));

const CONFIG = {
    server: { host: "localhost", port: 1000 },
    jwt: { secret: "abcdefghijklmnopqrstuvwxyz1234567890" },
    mysql: { host: "host", database: "mysql-db", user: "mysql-user", password: "mysql-password" },
    mongo: { host: "host", database: "mongo-db", user: "mongo-user", password: "mongo-password" },
};

const BASE = "2030-01-05T10:00:00.000Z";
const SAVED = "2030-01-06T08:00:00.000Z";
const BLOCKS = [{ type: "PARAGRAPH", content: { children: [{ type: "TEXT", text: "Hello" }] } }];

const DRAFT: LessonDraft = {
    schemaVersion: 1,
    baseUpdatedAt: new Date(BASE),
    updatedAt: new Date(SAVED),
    blocks: BLOCKS,
};
const DRAFT_JSON = { schemaVersion: 1, baseUpdatedAt: BASE, updatedAt: SAVED, blocks: BLOCKS };
const BODY = { schemaVersion: 1, baseUpdatedAt: BASE, blocks: BLOCKS };

let app: ReturnType<typeof buildApp>;
let adminToken: string;
let studentToken: string;

beforeEach(async () => {
    vi.clearAllMocks();
    app = buildApp({} as Pool, {} as Db, CONFIG, false);
    await app.ready();
    adminToken = app.jwt.sign({ sub: "1", role: Role.Admin, mustChangePassword: false });
    studentToken = app.jwt.sign({ sub: "2", role: Role.Student, mustChangePassword: false });
});

afterEach(async () => {
    await app.close();
});

function call(method: "GET" | "PUT" | "DELETE", url: string, jwt: string | null, body?: object) {
    return app.inject({
        method,
        url,
        headers: jwt === null ? {} : { authorization: `Bearer ${jwt}` },
        ...(body && { payload: body }),
    });
}

describe("GET /api/lessons/:lessonId/draft", () => {
    it("should answer 200 with the draft", async () => {
        // Arrange
        vi.mocked(getLessonDraft).mockResolvedValue(DRAFT);

        // Act
        const response = await call("GET", "/api/lessons/10/draft", adminToken);

        // Assert
        expect(getLessonDraft).toHaveBeenCalledWith(expect.anything(), expect.anything(), 10);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(DRAFT_JSON);
    });

    it("should answer 404 when the lesson has no draft", async () => {
        // Arrange
        vi.mocked(getLessonDraft).mockRejectedValue(new LessonDraftNotFoundError(10));

        // Act
        const response = await call("GET", "/api/lessons/10/draft", adminToken);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it("should answer 400 when the lesson id is not valid", async () => {
        expect((await call("GET", "/api/lessons/abc/draft", adminToken)).statusCode).toBe(400);
    });

    it("should answer 401 without a token and 403 to a student", async () => {
        expect((await call("GET", "/api/lessons/10/draft", null)).statusCode).toBe(401);
        expect((await call("GET", "/api/lessons/10/draft", studentToken)).statusCode).toBe(403);
        expect(getLessonDraft).not.toHaveBeenCalled();
    });
});

describe("PUT /api/lessons/:lessonId/draft", () => {
    it("should answer 200 with the saved draft", async () => {
        // Arrange
        vi.mocked(saveDraft).mockResolvedValue(DRAFT);

        // Act
        const response = await call("PUT", "/api/lessons/10/draft", adminToken, BODY);

        // Assert
        expect(saveDraft).toHaveBeenCalledWith(expect.anything(), expect.anything(), 10, BODY);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(DRAFT_JSON);
    });

    it.each([
        [{ ...BODY, baseUpdatedAt: "yesterday" }],
        [{ ...BODY, blocks: "not a list" }],
        [{ ...BODY, other: 1 }],
        [{ schemaVersion: 1, blocks: BLOCKS }],
    ])("should answer 400 for the body %j", async (body) => {
        // Act
        const response = await call("PUT", "/api/lessons/10/draft", adminToken, body);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(saveDraft).not.toHaveBeenCalled();
    });

    it("should answer 422 when the blocks are not lesson content", async () => {
        // Arrange
        vi.mocked(saveDraft).mockRejectedValue(new InvalidLessonContentError());

        // Act
        const response = await call("PUT", "/api/lessons/10/draft", adminToken, BODY);

        // Assert
        expect(response.statusCode).toBe(422);
    });

    it("should answer 404 when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(saveDraft).mockRejectedValue(new LessonNotFoundError(999));

        // Act & Assert
        expect((await call("PUT", "/api/lessons/999/draft", adminToken, BODY)).statusCode).toBe(404);
    });

    it("should answer 403 to a student", async () => {
        expect((await call("PUT", "/api/lessons/10/draft", studentToken, BODY)).statusCode).toBe(403);
        expect(saveDraft).not.toHaveBeenCalled();
    });
});

describe("DELETE /api/lessons/:lessonId/draft", () => {
    it("should answer 204 and discard the draft", async () => {
        // Arrange
        vi.mocked(discardDraft).mockResolvedValue(undefined);

        // Act
        const response = await call("DELETE", "/api/lessons/10/draft", adminToken);

        // Assert
        expect(discardDraft).toHaveBeenCalledWith(expect.anything(), expect.anything(), 10);
        expect(response.statusCode).toBe(204);
    });

    it("should answer 404 when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(discardDraft).mockRejectedValue(new LessonNotFoundError(999));

        // Act & Assert
        expect((await call("DELETE", "/api/lessons/999/draft", adminToken)).statusCode).toBe(404);
    });

    it("should answer 403 to a student", async () => {
        expect((await call("DELETE", "/api/lessons/10/draft", studentToken)).statusCode).toBe(403);
        expect(discardDraft).not.toHaveBeenCalled();
    });
});
