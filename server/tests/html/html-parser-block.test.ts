import { describe, it, expect } from "vitest";
import { load } from "cheerio";
import { parseBlocks } from "../../src/html/html-parser-block";
import {
    LessonBlockType,
    LessonInlineType,
} from "../../src/lessons/lessons-content/lesson-content-enum";
import type {
    LessonBlock,
    LessonInlineNode,
} from "../../src/lessons/lessons-content/lesson-content-types";

// Shared fixtures
function textNode(text: string): LessonInlineNode {
    return {
        type: LessonInlineType.Text,
        text,
    };
}

function paragraph(text: string): LessonBlock {
    return {
        type: LessonBlockType.Paragraph,
        content: { children: [textNode(text)] },
    };
}

function parse(html: string): LessonBlock[] {
    const cheerio = load(html);
    return parseBlocks(cheerio, cheerio("body"));
}

describe("parseBlocks", () => {
    const cases: {
        name: string;
        input: string;
        expected: LessonBlock[];
    }[] = [
        {
            name: "a paragraph",
            input: "<p>Hello world</p>",
            expected: [paragraph("Hello world")],
        },
        {
            name: "consecutive loose text as one paragraph",
            input: "Hello world",
            expected: [paragraph("Hello world")],
        },
        {
            name: "consecutive text nodes as one paragraph",
            input: "Hello <span>beautiful</span> world",
            expected: [
                {
                    type: LessonBlockType.Paragraph,
                    content: {
                        children: [textNode("Hello beautiful world")],
                    },
                },
            ],
        },
        {
            name: "loose inline elements as paragraph content",
            input: "Hello <strong>world</strong>",
            expected: [
                {
                    type: LessonBlockType.Paragraph,
                    content: {
                        children: [
                            textNode("Hello "),
                            {
                                type: LessonInlineType.Bold,
                                children: [textNode("world")],
                            },
                        ],
                    },
                },
            ],
        },
        {
            name: "loose content before and after a block",
            input: "Before <p>Inside</p> After",
            expected: [
                paragraph("Before"),
                paragraph("Inside"),
                paragraph("After"),
            ],
        },
        {
            name: "multiple recognized blocks in document order",
            input: "<p>First</p><h2>Second</h2><p>Third</p>",
            expected: [
                paragraph("First"),
                {
                    type: LessonBlockType.Heading,
                    content: {
                        level: 2,
                        children: [textNode("Second")],
                    },
                },
                paragraph("Third"),
            ],
        },
        {
            name: "an unknown container containing blocks",
            input: "<section><p>First</p><p>Second</p></section>",
            expected: [paragraph("First"), paragraph("Second")],
        },
        {
            name: "nested unknown containers containing blocks",
            input: "<section><div><p>Nested</p></div></section>",
            expected: [paragraph("Nested")],
        },
        {
            name: "loose content around blocks inside an unknown container",
            input: "<section>Before <p>Inside</p> After</section>",
            expected: [
                paragraph("Before"),
                paragraph("Inside"),
                paragraph("After"),
            ],
        },
        {
            name: "empty paragraphs",
            input: "<p></p><p> </p><p>Hello</p>",
            expected: [paragraph("Hello")],
        },
        {
            name: "comments between text nodes",
            input: "Hello<!-- ignored --> world",
            expected: [paragraph("Hello world")],
        },
        {
            name: "empty unknown containers",
            input: "<div></div><span> </span>",
            expected: [],
        },
        {
            name: "script elements",
            input: "Before<script>alert('bad')</script>After",
            expected: [paragraph("BeforeAfter")],
        },
        {
            name: "style elements",
            input: "Before<style>.hidden { display: none; }</style>After",
            expected: [paragraph("BeforeAfter")],
        },
    ];

    it.each(cases)("should parse $name", ({ input, expected }) => {
        expect(parse(input)).toEqual(expected);
    });
});
