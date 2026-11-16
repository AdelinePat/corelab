import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import FormData from "form-data";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import { buildApp, MAX_UPLOAD_BYTES } from "../../src/app";
import {
    importLessonFromHtml,
    updateLessonMetadata,
    updateLessonContent,
    getLesson,
    studentGetLesson,
} from "../../src/lessons/lesson-service";
import { CourseNotFoundError } from "../../src/courses/course-error";
import { HtmlParseError } from "../../src/html/html-parser-error";
import { ErrorCode } from "../../src/errors/error-code";
import { Role } from "../../src/users/user-types";
import type {
    Lesson,
    LessonContentDocument,
    LessonAndContent,
} from "../../src/lessons/lesson-types";
import {
    InvalidLessonContentError,
    LessonNotFoundError,
    FailToUpdateLessonDocument,
} from "../../src/lessons/lesson-error";
import {
    LessonBlockType,
    LessonInlineType,
} from "../../src/lessons/lessons-content/lesson-content-enum";
import type { LessonContent } from "../../src/lessons/lessons-content/lesson-content-types";
import {
    EmptyLessonContentError,
    UnsupportedLessonSchemaVersionError,
    LessonContentConflictError,
} from "../../src/lessons/lessons-content/lesson-content-error";

vi.mock("../../src/lessons/lesson-service", () => ({
    importLessonFromHtml: vi.fn(),
    createLesson: vi.fn(),
    softDeleteLesson: vi.fn(),
    updateLessonMetadata: vi.fn(),
    updateLessonContent: vi.fn(),
    getLesson: vi.fn(),
    studentGetLesson: vi.fn(),
}));

let app: ReturnType<typeof buildApp>;
let token: string;
let studentToken: string;
let studentTokenFlagged: string;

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

const HTML = "<h1>Intro</h1>";

const createdLesson: Lesson = {
    id: 10,
    courseId: 3,
    title: "Intro",
    position: 1,
};

beforeEach(async () => {
    vi.clearAllMocks();
    app = buildApp({} as Pool, {} as Db, CONFIG, false);
    await app.ready();
    token = app.jwt.sign({
        sub: "1",
        role: Role.Admin,
        mustChangePassword: false,
    });
    studentToken = app.jwt.sign({
        sub: "1",
        role: Role.Student,
        mustChangePassword: false,
    });
    studentTokenFlagged = app.jwt.sign({
        sub: "1",
        role: Role.Student,
        mustChangePassword: true,
    });
});

afterEach(async () => {
    await app.close();
});

describe("POST /api/courses/:courseId/lessons/import", () => {
    const courseId = 3;

    type UploadOptions = {
        fields?: Record<string, string>; // form fields are always text
        file?: Buffer | null; // null: send no file at all
        courseId?: number | string;
    };

    function importLessonRequest(jwt: string, options: UploadOptions = {}) {
        const {
            fields = { title: "Intro", position: "1" },
            file = Buffer.from(HTML),
            courseId: id = courseId,
        } = options;

        const form = new FormData();
        for (const [name, value] of Object.entries(fields)) {
            form.append(name, value);
        }
        if (file !== null) {
            form.append("file", file, { filename: "lesson.html" });
        }

        return app.inject({
            method: "POST",
            url: `/api/courses/${id}/lessons/import`,
            // getHeaders() carries the multipart boundary
            headers: { ...form.getHeaders(), authorization: `Bearer ${jwt}` },
            payload: form.getBuffer(),
        });
    }

    it("should answer 201 with the created lesson and give the metadata and the html to the service", async () => {
        // Arrange
        vi.mocked(importLessonFromHtml).mockResolvedValue(createdLesson);

        // Act
        const response = await importLessonRequest(token);

        // Assert
        // courseId and position reach the service as numbers: the schema converts the text values
        expect(importLessonFromHtml).toHaveBeenCalledOnce();
        expect(importLessonFromHtml).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
            { courseId, title: "Intro", position: 1 },
            HTML,
        );
        expect(response.statusCode).toBe(201);
        expect(response.json()).toEqual(createdLesson);
    });

    // The 4th argument of the service is the html text: it is the only one
    // these two tests look at, the others are checked in the 201 test.
    function htmlGivenToService(): string {
        return vi.mocked(importLessonFromHtml).mock.calls[0][3];
    }

    it("should decode accented characters as UTF-8", async () => {
        // Arrange
        vi.mocked(importLessonFromHtml).mockResolvedValue(createdLesson);
        const file = Buffer.from("<h1>Café</h1>"); // "é" takes 2 bytes in UTF-8

        // Act
        await importLessonRequest(token, { file });

        // Assert
        expect(htmlGivenToService()).toBe("<h1>Café</h1>");
    });

    it("should drop the byte-order mark some editors put at the start of a UTF-8 file", async () => {
        // Arrange
        vi.mocked(importLessonFromHtml).mockResolvedValue(createdLesson);
        // EF BB BF: 3 invisible bytes meaning "this file is UTF-8" (Windows Notepad adds them)
        const byteOrderMark = Buffer.from([0xef, 0xbb, 0xbf]);
        const file = Buffer.concat([byteOrderMark, Buffer.from(HTML)]);

        // Act
        await importLessonRequest(token, { file });

        // Assert
        // a leftover mark would be an invisible character in front of "<h1>"
        expect(htmlGivenToService()).toBe(HTML);
    });

    it("should answer 403 when a student tries to import a lesson", async () => {
        // Act
        const response = await importLessonRequest(studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(importLessonFromHtml).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await importLessonRequest(studentTokenFlagged);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(importLessonFromHtml).not.toHaveBeenCalled();
    });

    it.each<[string, UploadOptions]>([
        ["the file is missing", { file: null }],
        ["the title is missing", { fields: { position: "1" } }],
        ["the title is empty", { fields: { title: "", position: "1" } }],
        ["the position is missing", { fields: { title: "Intro" } }],
        ["the position is 0", { fields: { title: "Intro", position: "0" } }],
        [
            "the position is not an integer",
            { fields: { title: "Intro", position: "1.5" } },
        ],
        ["the courseId is not a number", { courseId: "abc" }],
        ["the courseId is 0", { courseId: 0 }],
    ])("should answer 400 when %s", async (_name, options) => {
        // Act
        const response = await importLessonRequest(token, options);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(importLessonFromHtml).not.toHaveBeenCalled();
    });

    it("should answer 400 when the body is JSON instead of a file upload", async () => {
        // Act
        const response = await app.inject({
            method: "POST",
            url: `/api/courses/${courseId}/lessons/import`,
            headers: { authorization: `Bearer ${token}` },
            payload: { title: "Intro", position: 1 },
        });

        // Assert
        expect(response.statusCode).toBe(400);
        expect(importLessonFromHtml).not.toHaveBeenCalled();
    });

    it("should answer 413 when the file is larger than the upload limit", async () => {
        // Arrange
        const file = Buffer.alloc(MAX_UPLOAD_BYTES + 1, "a");

        // Act
        const response = await importLessonRequest(token, { file });

        // Assert
        expect(response.statusCode).toBe(413);
        expect(importLessonFromHtml).not.toHaveBeenCalled();
    });

    it("should answer 404 when the course does not exist", async () => {
        // Arrange
        vi.mocked(importLessonFromHtml).mockRejectedValue(
            new CourseNotFoundError(courseId),
        );

        // Act
        const response = await importLessonRequest(token);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it("should answer 400 when the html cannot be parsed", async () => {
        // Arrange
        vi.mocked(importLessonFromHtml).mockRejectedValue(new HtmlParseError());

        // Act
        const response = await importLessonRequest(token);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(response.json().code).toBe(ErrorCode.HtmlInvalid);
    });

    it("should answer 422 when the lesson content is invalid", async () => {
        // Arrange
        vi.mocked(importLessonFromHtml).mockRejectedValue(
            new InvalidLessonContentError(),
        );

        // Act
        const response = await importLessonRequest(token);

        // Assert
        expect(response.statusCode).toBe(422);
        expect(response.json().code).toBe(ErrorCode.ValidationFailed);
    });

    it("should answer 422 when the html contains no content", async () => {
        vi.mocked(importLessonFromHtml).mockRejectedValue(
            new EmptyLessonContentError(),
        );

        const response = await importLessonRequest(token);

        expect(response.statusCode).toBe(422);
        expect(response.json().code).toBe(ErrorCode.ValidationFailed);
    });
});

describe("PUT /api/lessons/:lessonId", () => {
    beforeEach(() => {
        vi.mocked(updateLessonMetadata).mockResolvedValue(createdLesson);
    });

    const lessonId = 10;

    const updateRequest = {
        courseId: 5,
        title: "Updated lesson",
        position: 3,
    };

    function updateLessonRequest(
        jwt: string,
        body: unknown = updateRequest,
        id: number | string = lessonId,
    ) {
        return app.inject({
            method: "PUT",
            url: `/api/lessons/${id}`,
            headers: {
                authorization: `Bearer ${jwt}`,
                "content-type": "application/json",
            },
            payload: JSON.stringify(body),
        });
    }

    it("should answer 200 with the updated lesson and pass the correct data to the service", async () => {
        // Arrange
        const updatedLesson: Lesson = {
            id: lessonId,
            ...updateRequest,
        };
        vi.mocked(updateLessonMetadata).mockResolvedValue(updatedLesson);

        // Act
        const response = await updateLessonRequest(token);

        // Assert
        expect(updateLessonMetadata).toHaveBeenCalledOnce();
        expect(updateLessonMetadata).toHaveBeenCalledWith(
            expect.anything(),
            updatedLesson,
        );
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(updatedLesson);
    });

    it("should answer 403 when a student tries to update a lesson", async () => {
        // Act
        const response = await updateLessonRequest(studentToken);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(updateLessonMetadata).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        // Act
        const response = await updateLessonRequest(studentTokenFlagged);

        // Assert
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(updateLessonMetadata).not.toHaveBeenCalled();
    });

    it.each([
        ["the lesson ID is not a number", "abc"],
        ["the lesson ID is 0", 0],
    ])("should answer 400 when %s", async (_name, id) => {
        // Act
        const response = await updateLessonRequest(token, updateRequest, id);

        // Assert
        expect(response.statusCode).toBe(400);
        expect(updateLessonMetadata).not.toHaveBeenCalled();
    });

    it.each([
        {
            name: "the courseId is missing",
            body: { title: "Updated lesson", position: 3 },
        },
        { name: "the courseId is 0", body: { ...updateRequest, courseId: 0 } },
        { name: "the title is missing", body: { courseId: 5, position: 3 } },
        { name: "the title is empty", body: { ...updateRequest, title: "" } },
        {
            name: "the title is too long",
            body: { ...updateRequest, title: "a".repeat(256) },
        },
        {
            name: "the position is missing",
            body: { courseId: 5, title: "Updated lesson" },
        },
        { name: "the position is 0", body: { ...updateRequest, position: 0 } },
        {
            name: "the position is not an integer",
            body: { ...updateRequest, position: 1.5 },
        },
        {
            name: "the body contains an unexpected property",
            body: { ...updateRequest, id: lessonId },
        },
    ])("should answer 400 when $name", async ({ body }) => {
        const response = await updateLessonRequest(token, body);

        expect(response.statusCode).toBe(400);
        expect(updateLessonMetadata).not.toHaveBeenCalled();
    });

    it("should answer 404 when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(updateLessonMetadata).mockRejectedValue(
            new LessonNotFoundError(lessonId),
        );

        // Act
        const response = await updateLessonRequest(token);

        // Assert
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });
});

describe("PUT /api/lessons/:lessonId/content", () => {
    const lessonId = 10;

    // what the client sends
    const blocks: LessonContent = [
        {
            type: LessonBlockType.Paragraph,
            content: {
                children: [{ type: LessonInlineType.Text, text: "Hello" }],
            },
        },
    ];

    const requestBody = { schemaVersion: 1, updatedAt: null, blocks };

    const savedDocument: LessonContentDocument = {
        schemaVersion: 1,
        updatedAt: new Date("2026-01-01T10:00:00.000Z"),
        blocks,
    };

    function updateContentRequest(
        jwt: string,
        body: unknown = requestBody,
        id: number | string = lessonId,
    ) {
        return app.inject({
            method: "PUT",
            url: `/api/lessons/${id}/content`,
            headers: {
                authorization: `Bearer ${jwt}`,
                "content-type": "application/json",
            },
            payload: JSON.stringify(body),
        });
    }

    beforeEach(() => {
        vi.mocked(updateLessonContent).mockResolvedValue(savedDocument);
    });

    it("should answer 200 with the saved document and give the whole body to the service", async () => {
        // Act
        const response = await updateContentRequest(token);

        // Assert
        expect(updateLessonContent).toHaveBeenCalledOnce();
        expect(updateLessonContent).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
            lessonId, // a number: the schema converts the URL text
            requestBody,
        );
        expect(response.statusCode).toBe(200);
        // the Date becomes an ISO string on the wire
        expect(response.json()).toEqual({
            ...savedDocument,
            updatedAt: "2026-01-01T10:00:00.000Z",
        });
    });

    it("should send back what the service returns, not what the client sent", async () => {
        // Arrange: the service normalized the blocks and stamped its own version and date
        const normalized: LessonContentDocument = {
            schemaVersion: 1,
            updatedAt: new Date("2026-02-02T08:00:00.000Z"),
            blocks: [
                {
                    type: LessonBlockType.Paragraph,
                    content: {
                        children: [
                            {
                                type: LessonInlineType.Text,
                                text: "Hello world",
                            },
                        ],
                    },
                },
            ],
        };
        vi.mocked(updateLessonContent).mockResolvedValue(normalized);

        // Act
        const response = await updateContentRequest(token, {
            schemaVersion: 1,
            updatedAt: "2020-01-01T00:00:00.000Z", // the client's old date
            blocks: [
                ...blocks,
                { type: "PARAGRAPH", content: { children: [] } },
            ],
        });

        // Assert
        expect(response.json()).toEqual({
            ...normalized,
            updatedAt: "2026-02-02T08:00:00.000Z",
        });
    });

    it("should give the service the blocks as is, without validating their structure", async () => {
        // Arrange: the route only checks "array"; zod runs in the service
        const garbage = {
            schemaVersion: 1,
            updatedAt: null,
            blocks: [{ whatever: true }],
        };

        // Act
        await updateContentRequest(token, garbage);

        // Assert
        expect(updateLessonContent).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
            lessonId,
            garbage,
        );
    });

    it("should accept an ISO date for updatedAt and pass it to the service", async () => {
        // Arrange
        const body = {
            schemaVersion: 1,
            updatedAt: "2026-01-01T10:00:00.000Z",
            blocks,
        };

        // Act
        const response = await updateContentRequest(token, body);

        // Assert
        expect(response.statusCode).toBe(200);
        expect(updateLessonContent).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
            lessonId,
            body,
        );
    });

    it("should answer 403 when a student tries to edit a lesson content", async () => {
        const response = await updateContentRequest(studentToken);

        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(updateLessonContent).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        const response = await updateContentRequest(studentTokenFlagged);

        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(updateLessonContent).not.toHaveBeenCalled();
    });

    it.each([
        ["the lesson ID is not a number", "abc"],
        ["the lesson ID is 0", 0],
    ])("should answer 400 when %s", async (_name, id) => {
        const response = await updateContentRequest(token, requestBody, id);

        expect(response.statusCode).toBe(400);
        expect(updateLessonContent).not.toHaveBeenCalled();
    });

    it.each([
        ["schemaVersion is missing", { updatedAt: null, blocks }],
        ["updatedAt is missing", { schemaVersion: 1, blocks }],
        ["blocks is missing", { schemaVersion: 1, updatedAt: null }],
        ["schemaVersion is 0", { schemaVersion: 0, updatedAt: null, blocks }],
        [
            "schemaVersion is not an integer",
            { schemaVersion: 1.5, updatedAt: null, blocks },
        ],
        [
            "updatedAt is not a date",
            { schemaVersion: 1, updatedAt: "yesterday", blocks },
        ],
        [
            "blocks is an object",
            { schemaVersion: 1, updatedAt: null, blocks: {} },
        ],
        [
            "blocks has more than 1000 items",
            {
                schemaVersion: 1,
                updatedAt: null,
                blocks: new Array(1001).fill({}),
            },
        ],
        ["the body has an unexpected property", { ...requestBody, extra: 1 }],
        ["the body is a bare array (the old format)", blocks],
    ])("should answer 400 when %s", async (_name, body) => {
        const response = await updateContentRequest(token, body);

        expect(response.statusCode).toBe(400);
        expect(updateLessonContent).not.toHaveBeenCalled();
    });

    it("should answer 404 when the lesson does not exist", async () => {
        vi.mocked(updateLessonContent).mockRejectedValue(
            new LessonNotFoundError(lessonId),
        );

        const response = await updateContentRequest(token);

        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });

    it("should answer 422 when the content is invalid", async () => {
        vi.mocked(updateLessonContent).mockRejectedValue(
            new InvalidLessonContentError(),
        );

        const response = await updateContentRequest(token);

        expect(response.statusCode).toBe(422);
        expect(response.json().code).toBe(ErrorCode.ValidationFailed);
    });

    it("should answer 422 when nothing is left after normalization", async () => {
        vi.mocked(updateLessonContent).mockRejectedValue(
            new EmptyLessonContentError(),
        );

        const response = await updateContentRequest(token);

        expect(response.statusCode).toBe(422);
        expect(response.json().code).toBe(ErrorCode.ValidationFailed);
    });

    it("should answer a server error when saving the content fails", async () => {
        vi.mocked(updateLessonContent).mockRejectedValue(
            new FailToUpdateLessonDocument(),
        );

        const response = await updateContentRequest(token);

        expect(response.statusCode).toBeGreaterThanOrEqual(500);
    });

    it("should answer 409 when someone else saved in the meantime", async () => {
        vi.mocked(updateLessonContent).mockRejectedValue(
            new LessonContentConflictError(),
        );

        const response = await updateContentRequest(token);

        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe(ErrorCode.Conflict);
    });

    it("should answer 422 when the schema version is not supported", async () => {
        vi.mocked(updateLessonContent).mockRejectedValue(
            new UnsupportedLessonSchemaVersionError(2, 1),
        );

        const response = await updateContentRequest(token);

        expect(response.statusCode).toBe(422);
        expect(response.json().code).toBe(ErrorCode.ValidationFailed);
    });
});

describe("GET /api/lessons/:lessonId", () => {
    const lessonId = 10;

    const lesson: LessonAndContent = {
        metadata: {
            id: lessonId,
            courseId: 3,
            title: "Intro",
            position: 1,
            availableFrom: null,
        },
        content: {
            schemaVersion: 1,
            updatedAt: new Date("2026-01-01T10:00:00.000Z"),
            blocks: [
                {
                    type: LessonBlockType.Paragraph,
                    content: {
                        children: [{ type: LessonInlineType.Text, text: "Hi" }],
                    },
                },
            ],
        },
    };

    function getLessonRequest(jwt: string, id: number | string = lessonId) {
        return app.inject({
            method: "GET",
            url: `/api/lessons/${id}`,
            headers: { authorization: `Bearer ${jwt}` },
        });
    }

    it("should answer 200 with the whole lesson and give the numeric lesson ID to the service", async () => {
        vi.mocked(getLesson).mockResolvedValue(lesson);

        const response = await getLessonRequest(token);

        expect(getLesson).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
            lessonId,
        );
        expect(response.statusCode).toBe(200);
        // the Date becomes an ISO string on the wire
        expect(response.json()).toEqual({
            ...lesson,
            content: {
                ...lesson.content,
                updatedAt: "2026-01-01T10:00:00.000Z",
            },
        });
    });

    it("should answer 200 with a null updatedAt for a lesson without a document", async () => {
        vi.mocked(getLesson).mockResolvedValue({
            ...lesson,
            content: { schemaVersion: 1, updatedAt: null, blocks: [] },
        });

        const response = await getLessonRequest(token);

        expect(response.statusCode).toBe(200);
        expect(response.json().content).toEqual({
            schemaVersion: 1,
            updatedAt: null,
            blocks: [],
        });
    });

    it("should answer 403 when a student calls the admin route", async () => {
        const response = await getLessonRequest(studentToken);

        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(getLesson).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        const response = await getLessonRequest(studentTokenFlagged);

        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(getLesson).not.toHaveBeenCalled();
    });

    it.each([
        ["the lesson ID is not a number", "abc"],
        ["the lesson ID is 0", 0],
    ])("should answer 400 when %s", async (_name, id) => {
        const response = await getLessonRequest(token, id);

        expect(response.statusCode).toBe(400);
        expect(getLesson).not.toHaveBeenCalled();
    });

    it("should answer 404 when the lesson does not exist", async () => {
        vi.mocked(getLesson).mockRejectedValue(
            new LessonNotFoundError(lessonId),
        );

        const response = await getLessonRequest(token);

        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });
});

describe("GET /api/me/courses/:courseId/lessons/:lessonId", () => {
    const courseId = 3;
    const lessonId = 10;
    const tokenUserId = 1; // the "sub" of the tokens created in the top-level beforeEach

    const lesson: LessonAndContent = {
        metadata: {
            id: lessonId,
            courseId,
            title: "Intro",
            position: 1,
            availableFrom: new Date("2026-05-01T12:00:00.000Z"),
        },
        content: {
            schemaVersion: 1,
            updatedAt: new Date("2026-01-01T10:00:00.000Z"),
            blocks: [
                {
                    type: LessonBlockType.Paragraph,
                    content: {
                        children: [{ type: LessonInlineType.Text, text: "Hi" }],
                    },
                },
            ],
        },
    };

    function studentLessonRequest(
        jwt: string | null,
        ids: { courseId?: number | string; lessonId?: number | string } = {},
    ) {
        const { courseId: c = courseId, lessonId: l = lessonId } = ids;
        return app.inject({
            method: "GET",
            url: `/api/me/courses/${c}/lessons/${l}`,
            headers: jwt ? { authorization: `Bearer ${jwt}` } : {},
        });
    }

    it("should answer 200 with the whole lesson and give the service the user from the token and the numeric ids", async () => {
        vi.mocked(studentGetLesson).mockResolvedValue(lesson);

        const response = await studentLessonRequest(studentToken);

        expect(studentGetLesson).toHaveBeenCalledOnce();
        expect(studentGetLesson).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
            tokenUserId, // a number, taken from the token
            courseId,
            lessonId,
        );
        expect(response.statusCode).toBe(200);
        // the Dates become ISO strings on the wire
        expect(response.json()).toEqual({
            metadata: {
                ...lesson.metadata,
                availableFrom: "2026-05-01T12:00:00.000Z",
            },
            content: {
                ...lesson.content,
                updatedAt: "2026-01-01T10:00:00.000Z",
            },
        });
    });

    it("should answer 200 with a null availableFrom when the lesson has no release date", async () => {
        vi.mocked(studentGetLesson).mockResolvedValue({
            ...lesson,
            metadata: { ...lesson.metadata, availableFrom: null },
        });

        const response = await studentLessonRequest(studentToken);

        expect(response.statusCode).toBe(200);
        expect(response.json().metadata.availableFrom).toBeNull();
    });

    it("should answer 401 when no token is given", async () => {
        const response = await studentLessonRequest(null);

        expect(response.statusCode).toBe(401);
        expect(studentGetLesson).not.toHaveBeenCalled();
    });

    it("should answer 403 when an admin calls the student route", async () => {
        const response = await studentLessonRequest(token);

        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.Forbidden);
        expect(studentGetLesson).not.toHaveBeenCalled();
    });

    it("should answer PasswordChangeRequired before checking the role when the password was not changed yet", async () => {
        const response = await studentLessonRequest(studentTokenFlagged);

        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ErrorCode.PasswordChangeRequired);
        expect(studentGetLesson).not.toHaveBeenCalled();
    });

    it.each([
        ["the course ID is not a number", { courseId: "abc" }],
        ["the course ID is 0", { courseId: 0 }],
        ["the lesson ID is not a number", { lessonId: "abc" }],
        ["the lesson ID is 0", { lessonId: 0 }],
    ])("should answer 400 when %s", async (_name, ids) => {
        const response = await studentLessonRequest(studentToken, ids);

        expect(response.statusCode).toBe(400);
        expect(studentGetLesson).not.toHaveBeenCalled();
    });

    it("should answer 404 when the student has no access to the lesson", async () => {
        vi.mocked(studentGetLesson).mockRejectedValue(
            new LessonNotFoundError(lessonId),
        );

        const response = await studentLessonRequest(studentToken);

        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe(ErrorCode.NotFound);
    });
});
