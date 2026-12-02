import { describe, it, expect } from "vitest";
import { load } from "cheerio";
import { parseInlineNodes } from "../../src/html/html-parser-inline";
import type { LessonInlineNode } from "../../src/lessons/lessons-content/lesson-content-types";

function parseInline(html: string): LessonInlineNode[] {
    const cheerio = load(html);
    return parseInlineNodes(cheerio, cheerio("body").contents().toArray());
}

const text = (value: string): LessonInlineNode => ({ type: "TEXT", text: value }) as LessonInlineNode;

describe("parseInlineNodes: underline and crossed", () => {
    it.each([["u"], ["ins"]])("should read <%s> as UNDERLINE", (tag) => {
        expect(parseInline(`<${tag}>under</${tag}>`)).toEqual([{ type: "UNDERLINE", children: [text("under")] }]);
    });

    it.each([["s"], ["strike"], ["del"]])("should read <%s> as CROSSED", (tag) => {
        expect(parseInline(`<${tag}>old</${tag}>`)).toEqual([{ type: "CROSSED", children: [text("old")] }]);
    });

    it("should keep formats inside each other", () => {
        expect(parseInline("<u><strong>both</strong></u>")).toEqual([
            { type: "UNDERLINE", children: [{ type: "BOLD", children: [text("both")] }] },
        ]);
    });

    it("should drop an empty <u>", () => {
        expect(parseInline("a<u></u>b")).toEqual([text("ab")]);
    });
});

describe("parseInlineNodes: colors", () => {
    it("should read the color of a <span>", () => {
        expect(parseInline('<span style="color: #E11D48">red</span>')).toEqual([
            { type: "COLOR", color: "#e11d48", children: [text("red")] },
        ]);
    });

    it("should read the background of a <span> as HIGHLIGHT", () => {
        expect(parseInline('<span style="background-color: rgb(254, 240, 138)">hi</span>')).toEqual([
            { type: "HIGHLIGHT", color: "#fef08a", children: [text("hi")] },
        ]);
    });

    it("should put HIGHLIGHT outside COLOR when a span has both", () => {
        expect(parseInline('<span style="color:#1d4ed8; background:#fef08a">both</span>')).toEqual([
            {
                type: "HIGHLIGHT",
                color: "#fef08a",
                children: [{ type: "COLOR", color: "#1d4ed8", children: [text("both")] }],
            },
        ]);
    });

    it("should read <mark> as a yellow HIGHLIGHT, or with its own background", () => {
        expect(parseInline("<mark>note</mark>")).toEqual([
            { type: "HIGHLIGHT", color: "#fef08a", children: [text("note")] },
        ]);
        expect(parseInline('<mark style="background-color:#bbf7d0">note</mark>')).toEqual([
            { type: "HIGHLIGHT", color: "#bbf7d0", children: [text("note")] },
        ]);
    });

    it('should read <font color="red">', () => {
        expect(parseInline('<font color="red">old</font>')).toEqual([
            { type: "COLOR", color: "#ff0000", children: [text("old")] },
        ]);
    });

    it("should keep the color given on a format tag", () => {
        expect(parseInline('<strong style="color:#e11d48">alert</strong>')).toEqual([
            { type: "COLOR", color: "#e11d48", children: [{ type: "BOLD", children: [text("alert")] }] },
        ]);
    });

    it("should keep the text and drop a color it cannot read", () => {
        expect(parseInline('<span style="color: var(--brand)">text</span>')).toEqual([text("text")]);
        expect(parseInline('<span style="color: red; background: url(javascript:x)">text</span>')).toEqual([
            { type: "COLOR", color: "#ff0000", children: [text("text")] },
        ]);
    });

    it("should still unwrap a <span> without style", () => {
        expect(parseInline("a <span>b</span> c")).toEqual([text("a b c")]);
    });
});
