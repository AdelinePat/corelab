import { describe, it, expect } from "vitest";
import { load } from "cheerio";
import { parseInlineNodes } from "../../src/html/html-parser-inline";
import { LessonInlineType } from "../../src/lessons/lessons-content/lesson-content-enum";
import type { LessonInlineNode } from "../../src/lessons/lessons-content/lesson-content-types";

// Shared fixtures
function textNode(text: string): LessonInlineNode {
    return { type: LessonInlineType.Text, text };
}

function formattingNode(
    type:
        | LessonInlineType.Bold
        | LessonInlineType.Italic
        | LessonInlineType.Code,
    children: LessonInlineNode[],
): LessonInlineNode {
    return {
        type,
        children,
    };
}

function linkNode(
    href: string,
    children: LessonInlineNode[],
): LessonInlineNode {
    return {
        type: LessonInlineType.Link,
        href,
        children,
    };
}

const lineBreakNode: LessonInlineNode = {
    type: LessonInlineType.LineBreak,
};

function parseInline(html: string): LessonInlineNode[] {
    const cheerio = load(html);
    return parseInlineNodes(cheerio, cheerio("body").contents().toArray());
}

describe("parseInlineNodes", () => {
    const cases: {
        name: string;
        input: string;
        expected: LessonInlineNode[];
    }[] = [
        {
            name: "plain text",
            input: "Hello world",
            expected: [textNode("Hello world")],
        },
        {
            name: "collapse consecutive whitespace",
            input: "Hello   world",
            expected: [textNode("Hello world")],
        },
        {
            name: "bold text using strong",
            input: "<strong>Hello</strong>",
            expected: [
                formattingNode(LessonInlineType.Bold, [textNode("Hello")]),
            ],
        },
        {
            name: "bold text using b",
            input: "<b>Hello</b>",
            expected: [
                formattingNode(LessonInlineType.Bold, [textNode("Hello")]),
            ],
        },
        {
            name: "italic text using em",
            input: "<em>Hello</em>",
            expected: [
                formattingNode(LessonInlineType.Italic, [textNode("Hello")]),
            ],
        },
        {
            name: "italic text using i",
            input: "<i>Hello</i>",
            expected: [
                formattingNode(LessonInlineType.Italic, [textNode("Hello")]),
            ],
        },
        {
            name: "inline code",
            input: "<code>const answer = 42;</code>",
            expected: [
                formattingNode(LessonInlineType.Code, [
                    textNode("const answer = 42;"),
                ]),
            ],
        },
        {
            name: "a line break",
            input: "Hello<br>world",
            expected: [textNode("Hello"), lineBreakNode, textNode("world")],
        },
        {
            name: "a link with a valid URL",
            input: '<a href="https://example.com">Example</a>',
            expected: [linkNode("https://example.com/", [textNode("Example")])],
        },
        {
            name: "a link with an unsafe URL",
            input: '<a href="javascript:alert(1)">Example</a>',
            expected: [textNode("Example")],
        },
        {
            name: "a link without an href",
            input: "<a>Example</a>",
            expected: [textNode("Example")],
        },
        {
            name: "an empty link",
            input: '<a href="https://example.com"></a>',
            expected: [],
        },
        {
            name: "an unknown tag",
            input: "<span>Hello</span>",
            expected: [textNode("Hello")],
        },
        {
            name: "nested formatting",
            input: "<strong>Hello <em>world</em></strong>",
            expected: [
                formattingNode(LessonInlineType.Bold, [
                    textNode("Hello "),
                    formattingNode(LessonInlineType.Italic, [
                        textNode("world"),
                    ]),
                ]),
            ],
        },
        {
            name: "adjacent text around an inline element",
            input: "Hello <strong>beautiful</strong> world",
            expected: [
                textNode("Hello "),
                formattingNode(LessonInlineType.Bold, [textNode("beautiful")]),
                textNode(" world"),
            ],
        },
        {
            name: "a comment",
            input: "Hello<!-- ignored -->world",
            expected: [textNode("Helloworld")],
        },
        {
            name: "a script element",
            input: "Hello<script>alert('bad')</script>world",
            expected: [textNode("Helloworld")],
        },
        {
            name: "a style element",
            input: "Hello<style>.hidden { display: none; }</style>world",
            expected: [textNode("Helloworld")],
        },
    ];

    it.each(cases)("should parse $name", ({ input, expected }) => {
        expect(parseInline(input)).toEqual(expected);
    });
});
