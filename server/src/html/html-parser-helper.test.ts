import { describe, it, expect } from "vitest";
import {
    trimInlineEdges,
    appendInlineNodes,
    sanitizeUrl,
} from "./html-parser-helper";
import { HtmlInlineType } from "./html-parser-types";
import type {
    HtmlInlineNode,
    HtmlInlineText,
    HtmlInlineFormatting,
} from "./html-parser-types";

// -----------------------------------------------------------------------------
// Shared fixtures
// -----------------------------------------------------------------------------

function textNode(text: string): HtmlInlineText {
    return {
        type: HtmlInlineType.Text,
        text,
    };
}

function boldNode(children: HtmlInlineNode[]): HtmlInlineFormatting {
    return {
        type: HtmlInlineType.Bold,
        children,
    };
}

// -----------------------------------------------------------------------------
// trimInlineEdges
// -----------------------------------------------------------------------------

describe("trimInlineEdges", () => {
    const trimInlineEdgesCases: {
        name: string;
        input: HtmlInlineNode[];
        expected: HtmlInlineNode[];
    }[] = [
        {
            name: "leading and trailing whitespace",
            input: [textNode("  hello world  ")],
            expected: [textNode("hello world")],
        },
        {
            name: "leading whitespace across multiple text nodes",
            input: [textNode("  "), textNode("hello")],
            expected: [textNode("hello")],
        },
        {
            name: "trailing whitespace across multiple text nodes",
            input: [textNode("hello"), textNode("  ")],
            expected: [textNode("hello")],
        },
        {
            name: "empty text nodes at the edges",
            input: [textNode(""), textNode("hello"), textNode("")],
            expected: [textNode("hello")],
        },
        {
            name: "whitespace inside nested inline nodes",
            input: [
                textNode("  "),
                boldNode([textNode("  hello  ")]),
                textNode("  "),
            ],
            expected: [boldNode([textNode("hello")])],
        },
        {
            name: "internal whitespace",
            input: [textNode("hello   world")],
            expected: [textNode("hello   world")],
        },
        {
            name: "non-breaking spaces",
            input: [textNode("\u00A0hello\u00A0")],
            expected: [textNode("\u00A0hello\u00A0")],
        },
        {
            name: "an empty array",
            input: [],
            expected: [],
        },
    ];

    it.each(trimInlineEdgesCases)(
        "should trim $name",
        ({ input, expected }) => {
            const nodes = structuredClone(input);

            trimInlineEdges(nodes);

            expect(nodes).toEqual(expected);
        },
    );
});

// -----------------------------------------------------------------------------
// appendInlineNode
// -----------------------------------------------------------------------------

describe("appendInlineNodes", () => {
    it("should append text nodes to an empty array", () => {
        const target: HtmlInlineNode[] = [];

        appendInlineNodes(target, [textNode("hello")]);

        expect(target).toEqual([textNode("hello")]);
    });

    it("should merge adjacent text nodes", () => {
        const target: HtmlInlineNode[] = [textNode("hello")];

        appendInlineNodes(target, [textNode(" world")]);

        expect(target).toEqual([textNode("hello world")]);
    });

    it("should not merge text nodes separated by another inline node", () => {
        const target: HtmlInlineNode[] = [
            textNode("hello"),
            boldNode([textNode("beautiful")]),
        ];

        appendInlineNodes(target, [textNode(" world")]);

        expect(target).toEqual([
            textNode("hello"),
            boldNode([textNode("beautiful")]),
            textNode(" world"),
        ]);
    });

    it("should append non-text inline nodes without merging", () => {
        const target: HtmlInlineNode[] = [textNode("hello")];
        const bold = boldNode([textNode("world")]);

        appendInlineNodes(target, [bold]);

        expect(target).toEqual([textNode("hello"), bold]);
    });

    it("should merge adjacent text nodes within the incoming array", () => {
        const target: HtmlInlineNode[] = [textNode("hello")];

        appendInlineNodes(target, [
            textNode(" "),
            textNode("beautiful"),
            textNode(" world"),
        ]);

        expect(target).toEqual([textNode("hello beautiful world")]);
    });
});

// -----------------------------------------------------------------------------
// sanitizeUrl
// -----------------------------------------------------------------------------

describe("sanitizeUrl", () => {
    it.each([
        {
            name: "an HTTP URL",
            input: "http://example.com/image.png",
            expected: "http://example.com/image.png",
        },
        {
            name: "an HTTPS URL",
            input: "https://example.com/image.png",
            expected: "https://example.com/image.png",
        },
        {
            name: "an HTTPS URL with a port and path",
            input: "https://example.com:8443/path/image.png",
            expected: "https://example.com:8443/path/image.png",
        },
        {
            name: "a URL with surrounding whitespace",
            input: "  https://example.com/image.png  ",
            expected: "https://example.com/image.png",
        },
        {
            name: "a root-relative path",
            input: "/images/image.png",
            expected: "/images/image.png",
        },
        {
            name: "a dot-relative path",
            input: "./images/image.png",
            expected: "./images/image.png",
        },
    ])("should accept $name", ({ input, expected }) => {
        expect(sanitizeUrl(input)).toBe(expected);
    });

    it.each([
        { name: "an empty string", input: "" },
        { name: "only whitespace", input: "   " },
        { name: "a protocol-relative URL", input: "//example.com/image.png" },
        { name: "a JavaScript URL", input: "javascript:alert(1)" },
        { name: "a data URL", input: "data:image/png;base64,AAAA" },
        { name: "a mailto URL", input: "mailto:test@example.com" },
        { name: "a telephone URL", input: "tel:+123456789" },
        { name: "an FTP URL", input: "ftp://example.com/file" },
        {
            name: "a URL with credentials",
            input: "https://user:password@example.com/",
        },
        {
            name: "a URL containing a backslash",
            input: "https://example.com\\image.png",
        },
        {
            name: "a URL containing a newline",
            input: "https://example.com/\nimage.png",
        },
        {
            name: "a URL containing a tab",
            input: "https://example.com/\timage.png",
        },
        { name: "a plain relative path", input: "images/image.png" },
        { name: "a malformed absolute URL", input: "https://" },
    ])("should reject $name", ({ input }) => {
        expect(sanitizeUrl(input)).toBeNull();
    });
});
