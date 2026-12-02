import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import {
    discardDraft,
    getLessonDraft,
    saveDraft,
} from "../../src/lessons/lesson-draft-service";
import { findLessonById } from "../../src/lessons/lesson-repository";
import {
    deleteLessonDraft,
    findLessonDraft,
    saveLessonDraft,
} from "../../src/lessons/lesson-draft-repository";
import { LessonDraftNotFoundError } from "../../src/lessons/lesson-draft-error";
import { InvalidLessonContentError, LessonNotFoundError } from "../../src/lessons/lesson-error";
import { UnsupportedLessonSchemaVersionError } from "../../src/lessons/lessons-content/lesson-content-error";
import type { LessonDraft } from "../../src/lessons/lesson-draft-types";

vi.mock("../../src/lessons/lesson-repository", () => ({
    findLessonById: vi.fn(),
}));
vi.mock("../../src/lessons/lesson-draft-repository", () => ({
    findLessonDraft: vi.fn(),
    saveLessonDraft: vi.fn(),
    deleteLessonDraft: vi.fn(),
}));

const pool = {} as Pool;
const db = {} as Db;
const LESSON = { id: 10, courseId: 1, title: "Variables", position: 1 };
const BASE = "2030-01-05T10:00:00.000Z";

// an unfinished paragraph: accepted in a draft, refused at publish time
const UNFINISHED = [{ type: "PARAGRAPH", content: { children: [{ type: "TEXT", text: "" }] } }];

const DRAFT: LessonDraft = {
    schemaVersion: 1,
    baseUpdatedAt: new Date(BASE),
    updatedAt: new Date("2030-01-06T08:00:00Z"),
    blocks: UNFINISHED,
};

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(findLessonById).mockResolvedValue(LESSON);
});

describe("getLessonDraft", () => {
    it("should return the draft of the lesson", async () => {
        // Arrange
        vi.mocked(findLessonDraft).mockResolvedValue(DRAFT);

        // Act & Assert
        expect(await getLessonDraft(pool, db, LESSON.id)).toEqual(DRAFT);
        expect(findLessonDraft).toHaveBeenCalledWith(db, LESSON.id);
    });

    it("should throw LessonDraftNotFoundError when the lesson has no draft", async () => {
        // Arrange
        vi.mocked(findLessonDraft).mockResolvedValue(null);

        // Act & Assert
        await expect(getLessonDraft(pool, db, LESSON.id)).rejects.toBeInstanceOf(
            LessonDraftNotFoundError,
        );
    });

    it("should throw LessonNotFoundError when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(null);

        // Act & Assert
        await expect(getLessonDraft(pool, db, 999)).rejects.toBeInstanceOf(LessonNotFoundError);
        expect(findLessonDraft).not.toHaveBeenCalled();
    });
});

describe("saveDraft", () => {
    it("should save the blocks as they are, with the base version and the time of the save", async () => {
        // Act
        const draft = await saveDraft(pool, db, LESSON.id, {
            schemaVersion: 1,
            baseUpdatedAt: BASE,
            blocks: UNFINISHED as never,
        });

        // Assert
        expect(draft.blocks).toEqual(UNFINISHED);
        expect(draft.baseUpdatedAt).toEqual(new Date(BASE));
        expect(draft.updatedAt).toBeInstanceOf(Date);
        expect(saveLessonDraft).toHaveBeenCalledWith(db, LESSON.id, draft);
    });

    it("should keep baseUpdatedAt null when nothing was published yet", async () => {
        // Act
        const draft = await saveDraft(pool, db, LESSON.id, {
            schemaVersion: 1,
            baseUpdatedAt: null,
            blocks: [] as never,
        });

        // Assert
        expect(draft.baseUpdatedAt).toBeNull();
    });

    it("should refuse blocks that do not have the shape of lesson content", async () => {
        // Act & Assert
        await expect(
            saveDraft(pool, db, LESSON.id, {
                schemaVersion: 1,
                baseUpdatedAt: null,
                blocks: [{ type: "NOT_A_BLOCK" }] as never,
            }),
        ).rejects.toBeInstanceOf(InvalidLessonContentError);
        expect(saveLessonDraft).not.toHaveBeenCalled();
    });

    it("should refuse another schema version", async () => {
        // Act & Assert
        await expect(
            saveDraft(pool, db, LESSON.id, { schemaVersion: 2, baseUpdatedAt: null, blocks: [] as never }),
        ).rejects.toBeInstanceOf(UnsupportedLessonSchemaVersionError);
    });

    it("should throw LessonNotFoundError when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            saveDraft(pool, db, 999, { schemaVersion: 1, baseUpdatedAt: null, blocks: [] as never }),
        ).rejects.toBeInstanceOf(LessonNotFoundError);
        expect(saveLessonDraft).not.toHaveBeenCalled();
    });
});

describe("discardDraft", () => {
    it("should delete the draft of the lesson", async () => {
        // Act
        await discardDraft(pool, db, LESSON.id);

        // Assert
        expect(deleteLessonDraft).toHaveBeenCalledWith(db, LESSON.id);
    });

    it("should not fail when there was no draft", async () => {
        // Arrange
        vi.mocked(deleteLessonDraft).mockResolvedValue(false);

        // Act & Assert
        await expect(discardDraft(pool, db, LESSON.id)).resolves.toBeUndefined();
    });

    it("should throw LessonNotFoundError when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(null);

        // Act & Assert
        await expect(discardDraft(pool, db, 999)).rejects.toBeInstanceOf(LessonNotFoundError);
        expect(deleteLessonDraft).not.toHaveBeenCalled();
    });
});
