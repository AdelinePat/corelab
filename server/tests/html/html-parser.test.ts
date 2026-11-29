import { describe, it, expect, vi, beforeEach } from "vitest";
import { load } from "cheerio";
import { HtmlParseError } from "../../src/html/html-parser-error";
import { parseHtml } from "../../src/html/html-parser";
import { parseBlocks } from "../../src/html/html-parser-block";
import {
    LessonBlockType,
    LessonInlineType,
} from "../../src/lessons/lessons-content/lesson-content-enum";
import type { HtmlDocument } from "../../src/html/html-parser-types";

vi.mock("../../src/html/html-parser-block", () => ({
    parseBlocks: vi.fn(),
}));

vi.mock("cheerio", async (importOriginal) => {
    const actual = await importOriginal<typeof import("cheerio")>();

    return {
        ...actual,
        load: vi.fn(actual.load),
    };
});

const parseBlocksMock = vi.mocked(parseBlocks);

describe("parseHtml", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        parseBlocksMock.mockReset();
        vi.mocked(load).mockReset();
    });

    it("should parse the HTML document body", () => {
        const expected: HtmlDocument = [
            {
                type: LessonBlockType.Paragraph,
                content: {
                    children: [
                        { type: LessonInlineType.Text, text: "Hello world" },
                    ],
                },
            },
        ];

        parseBlocksMock.mockReturnValue(expected);

        const result = parseHtml(
            "<html><body><p>Hello world</p></body></html>",
        );

        expect(result).toBe(expected);
        expect(parseBlocksMock).toHaveBeenCalledOnce();

        const [, body] = parseBlocksMock.mock.calls[0];
        expect(body.html()).toBe("<p>Hello world</p>");
    });

    it("should preserve HtmlParseError instances thrown by parseBlocks", () => {
        const error = new HtmlParseError("Original error");
        parseBlocksMock.mockImplementation(() => {
            throw error;
        });

        expect(() => parseHtml("<p>Hello world</p>")).toThrow(error);
    });

    it("should wrap unexpected errors thrown by parseBlocks", () => {
        const originalError = new Error("Unexpected error");
        parseBlocksMock.mockImplementation(() => {
            throw originalError;
        });

        let thrownError: unknown;

        try {
            parseHtml("<p>Hello world</p>");
        } catch (error) {
            thrownError = error;
        }

        expect(thrownError).toBeInstanceOf(HtmlParseError);
        expect(thrownError).toHaveProperty("cause", originalError);
    });

    it("should wrap errors thrown by Cheerio without calling parseBlocks", () => {
        const originalError = new Error("Cheerio failed");

        vi.mocked(load).mockImplementation(() => {
            throw originalError;
        });

        let thrownError: unknown;

        try {
            parseHtml("<p>Hello world</p>");
        } catch (error) {
            thrownError = error;
        }

        expect(thrownError).toBeInstanceOf(HtmlParseError);
        expect(thrownError).toHaveProperty("cause", originalError);
        expect(parseBlocksMock).not.toHaveBeenCalled();
    });
});
