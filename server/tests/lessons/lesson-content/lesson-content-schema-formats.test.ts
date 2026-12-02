import { describe, it, expect } from "vitest";
import {
    lessonContentDraftSchema,
    lessonContentSchema,
} from "../../../src/lessons/lessons-content/lesson-content-schema";
import { normalizeLessonContent } from "../../../src/lessons/lessons-content/lesson-content-normalize";
import type { LessonContent } from "../../../src/lessons/lessons-content/lesson-content-types";

const text = (value: string) => ({ type: "TEXT", text: value });
const paragraph = (...children: unknown[]) => [{ type: "PARAGRAPH", content: { children } }];

describe("lessonContentSchema: underline, crossed, colors", () => {
    it("should accept every way of formatting a text", () => {
        const content = paragraph(
            { type: "BOLD", children: [text("bold")] },
            { type: "ITALIC", children: [text("italic")] },
            { type: "UNDERLINE", children: [text("underlined")] },
            { type: "CROSSED", children: [text("crossed")] },
            { type: "COLOR", color: "#e11d48", children: [text("red")] },
            { type: "HIGHLIGHT", color: "#fef08a", children: [text("highlighted")] },
            { type: "CODE", children: [text("code")] },
        );
        expect(lessonContentSchema.safeParse(content).success).toBe(true);
    });

    it("should accept formats inside each other", () => {
        const content = paragraph({
            type: "HIGHLIGHT",
            color: "#fef08a",
            children: [{ type: "COLOR", color: "#1d4ed8", children: [{ type: "UNDERLINE", children: [text("x")] }] }],
        });
        expect(lessonContentSchema.safeParse(content).success).toBe(true);
    });

    it.each([
        ["a CSS value", "red; background: url(x)"],
        ["a color name", "red"],
        ["a short hex", "#f00"],
        ["upper case", "#E11D48"],
    ])("should refuse %s as a stored color", (_case, color) => {
        expect(lessonContentSchema.safeParse(paragraph({ type: "COLOR", color, children: [text("x")] })).success).toBe(
            false,
        );
    });

    it("should refuse a COLOR or HIGHLIGHT without a color", () => {
        expect(lessonContentSchema.safeParse(paragraph({ type: "COLOR", children: [text("x")] })).success).toBe(false);
        expect(lessonContentSchema.safeParse(paragraph({ type: "HIGHLIGHT", children: [text("x")] })).success).toBe(
            false,
        );
    });

    it("should refuse a color on a format that has none", () => {
        const content = paragraph({ type: "UNDERLINE", color: "#e11d48", children: [text("x")] });
        expect(lessonContentSchema.safeParse(content).success).toBe(false);
    });

    it("should refuse an empty underline in the stored content, but accept it in a draft", () => {
        const content = paragraph({ type: "UNDERLINE", children: [] });
        expect(lessonContentSchema.safeParse(content).success).toBe(false);
        expect(lessonContentDraftSchema.safeParse(content).success).toBe(true);
    });
});

describe("normalizeLessonContent: underline, crossed, colors", () => {
    it("should write every color as #rrggbb", () => {
        const draft = paragraph(
            { type: "COLOR", color: "#F00", children: [text("a")] },
            { type: "HIGHLIGHT", color: "rgb(254, 240, 138)", children: [text("b")] },
        ) as unknown as LessonContent;

        const normalized = normalizeLessonContent(draft);

        expect(normalized).toEqual(
            paragraph(
                { type: "COLOR", color: "#ff0000", children: [text("a")] },
                { type: "HIGHLIGHT", color: "#fef08a", children: [text("b")] },
            ),
        );
        expect(lessonContentSchema.safeParse(normalized).success).toBe(true);
    });

    it("should leave a color that is no color as it is, so the strict schema refuses it", () => {
        const draft = paragraph({ type: "COLOR", color: "url(x)", children: [text("a")] }) as unknown as LessonContent;

        const normalized = normalizeLessonContent(draft);

        expect(lessonContentSchema.safeParse(normalized).success).toBe(false);
    });

    it("should drop empty underline, crossed and color nodes", () => {
        const draft = paragraph(
            text("kept"),
            { type: "UNDERLINE", children: [] },
            { type: "CROSSED", children: [text("")] },
            { type: "COLOR", color: "#ff0000", children: [] },
        ) as unknown as LessonContent;

        expect(normalizeLessonContent(draft)).toEqual(paragraph(text("kept")));
    });
});
