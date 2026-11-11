import { describe, it, expect } from "vitest";
import { load } from "cheerio";
import { parseInlineNodes } from "./html-parser-inline";
import { HtmlInlineType } from "./html-parser-types";
import type { HtmlInlineNode } from "./html-parser-types";

// Shared fixtures
function textNode(text: string): HtmlInlineNode {
    return { type: HtmlInlineType.Text, text };
}

function formattingNode(
    type: HtmlInlineType.Bold | HtmlInlineType.Italic | HtmlInlineType.Code,
    children: HtmlInlineNode[],
): HtmlInlineNode {
    return {
        type,
        children,
    };
}

function linkNode(href: string, children: HtmlInlineNode[]): HtmlInlineNode {
    return {
        type: HtmlInlineType.Link,
        href,
        children,
    };
}

const lineBreakNode: HtmlInlineNode = {
    type: HtmlInlineType.LineBreak,
};

function parseInline(html: string): HtmlInlineNode[] {
    const cheerio = load(html);
    return parseInlineNodes(cheerio, cheerio("body").contents().toArray());
}

describe("parseInlineNodes", () => {
    const cases: {
        name: string;
        input: string;
        expected: HtmlInlineNode[];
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
                formattingNode(HtmlInlineType.Bold, [textNode("Hello")]),
            ],
        },
        {
            name: "bold text using b",
            input: "<b>Hello</b>",
            expected: [
                formattingNode(HtmlInlineType.Bold, [textNode("Hello")]),
            ],
        },
        {
            name: "italic text using em",
            input: "<em>Hello</em>",
            expected: [
                formattingNode(HtmlInlineType.Italic, [textNode("Hello")]),
            ],
        },
        {
            name: "italic text using i",
            input: "<i>Hello</i>",
            expected: [
                formattingNode(HtmlInlineType.Italic, [textNode("Hello")]),
            ],
        },
        {
            name: "inline code",
            input: "<code>const answer = 42;</code>",
            expected: [
                formattingNode(HtmlInlineType.Code, [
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
                formattingNode(HtmlInlineType.Bold, [
                    textNode("Hello "),
                    formattingNode(HtmlInlineType.Italic, [textNode("world")]),
                ]),
            ],
        },
        {
            name: "adjacent text around an inline element",
            input: "Hello <strong>beautiful</strong> world",
            expected: [
                textNode("Hello "),
                formattingNode(HtmlInlineType.Bold, [textNode("beautiful")]),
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
