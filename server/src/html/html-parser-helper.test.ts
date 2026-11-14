import { describe, it, expect } from "vitest";
import { trimInlineEdges, appendInlineNodes } from "./html-parser-helper";
import { LessonInlineType } from "../lessons/lessons-content/lesson-content-enum";
import type {
    LessonInlineNode,
    LessonInlineText,
    LessonInlineFormatting,
} from "../lessons/lessons-content/lesson-content-types";

// -----------------------------------------------------------------------------
// Shared fixtures
// -----------------------------------------------------------------------------

function textNode(text: string): LessonInlineText {
    return {
        type: LessonInlineType.Text,
        text,
    };
}

function boldNode(children: LessonInlineNode[]): LessonInlineFormatting {
    return {
        type: LessonInlineType.Bold,
        children,
    };
}

// -----------------------------------------------------------------------------
// trimInlineEdges
// -----------------------------------------------------------------------------

describe("trimInlineEdges", () => {
    const trimInlineEdgesCases: {
        name: string;
        input: LessonInlineNode[];
        expected: LessonInlineNode[];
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
        const target: LessonInlineNode[] = [];

        appendInlineNodes(target, [textNode("hello")]);

        expect(target).toEqual([textNode("hello")]);
    });

    it("should merge adjacent text nodes", () => {
        const target: LessonInlineNode[] = [textNode("hello")];

        appendInlineNodes(target, [textNode(" world")]);

        expect(target).toEqual([textNode("hello world")]);
    });

    it("should not merge text nodes separated by another inline node", () => {
        const target: LessonInlineNode[] = [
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
        const target: LessonInlineNode[] = [textNode("hello")];
        const bold = boldNode([textNode("world")]);

        appendInlineNodes(target, [bold]);

        expect(target).toEqual([textNode("hello"), bold]);
    });

    it("should merge adjacent text nodes within the incoming array", () => {
        const target: LessonInlineNode[] = [textNode("hello")];

        appendInlineNodes(target, [
            textNode(" "),
            textNode("beautiful"),
            textNode(" world"),
        ]);

        expect(target).toEqual([textNode("hello beautiful world")]);
    });
});
