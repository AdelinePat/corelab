import { describe, it, expect } from "vitest";
import {
    trimInlineEdges,
    appendInlineNodes,
    normalizeLessonContent,
} from "../../../src/lessons/lessons-content/lesson-content-normalize";
import {
    LessonBlockType,
    LessonInlineType,
} from "../../../src/lessons/lessons-content/lesson-content-enum";
import { parseHtml } from "../../../src//html/html-parser";
import type {
    LessonBlock,
    LessonInlineNode,
    LessonInlineText,
    LessonInlineFormatting,
} from "../../../src/lessons/lessons-content/lesson-content-types";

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

function lineBreak(): LessonInlineNode {
    return { type: LessonInlineType.LineBreak };
}

function linkNode(
    href: string,
    children: LessonInlineNode[],
): LessonInlineNode {
    return { type: LessonInlineType.Link, href, children };
}

function paragraphOf(...children: LessonInlineNode[]): LessonBlock {
    return { type: LessonBlockType.Paragraph, content: { children } };
}

function headingOf(...children: LessonInlineNode[]): LessonBlock {
    return { type: LessonBlockType.Heading, content: { level: 2, children } };
}

function codeBlock(code: string, language: string | null = null): LessonBlock {
    return { type: LessonBlockType.CodeBlock, content: { language, code } };
}

function listOf(...items: LessonBlock[][]): LessonBlock {
    return {
        type: LessonBlockType.List,
        content: {
            isOrdered: false,
            items: items.map((blocks) => ({ blocks })),
        },
    };
}

function cell(blocks: LessonBlock[] = []) {
    return { isHeader: false, colSpan: 1, rowSpan: 1, blocks };
}

function tableOf(
    rows: ReturnType<typeof cell>[][],
    caption: LessonInlineNode[] | null = null,
): LessonBlock {
    return {
        type: LessonBlockType.Table,
        content: { caption, rows: rows.map((cells) => ({ cells })) },
    };
}

// normalizes ONE paragraph and gives back its children ([] means the paragraph was dropped)
function normalizedChildren(
    ...children: LessonInlineNode[]
): LessonInlineNode[] {
    const [block] = normalizeLessonContent([paragraphOf(...children)]);
    return block?.type === LessonBlockType.Paragraph
        ? block.content.children
        : [];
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

// -----------------------------------------------------------------------------
// normalizeLessonContent: inline rules
// -----------------------------------------------------------------------------

describe("normalizeLessonContent inline content", () => {
    const cases: {
        name: string;
        input: LessonInlineNode[];
        expected: LessonInlineNode[];
    }[] = [
        {
            name: "collapse runs of spaces, tabs and newlines into one space",
            input: [textNode("hello   world\n\tagain")],
            expected: [textNode("hello world again")],
        },
        {
            name: "trim the edges",
            input: [textNode("  hello  ")],
            expected: [textNode("hello")],
        },
        {
            name: "keepsnon-breaking spaces",
            input: [textNode("\u00A0hello\u00A0")],
            expected: [textNode("\u00A0hello\u00A0")],
        },
        {
            name: "mergesadjacent text nodes and collapses the space between them",
            input: [textNode("hello "), textNode(" world")],
            expected: [textNode("hello world")],
        },
        {
            name: "drop an empty bold and merges the texts around it",
            input: [textNode("a"), boldNode([]), textNode("b")],
            expected: [textNode("ab")],
        },
        {
            name: "drop nested empty formatting",
            input: [textNode("a"), boldNode([boldNode([])])],
            expected: [textNode("a")],
        },
        {
            name: "drop a bold that only contains an empty text",
            input: [textNode("a"), boldNode([textNode("")])],
            expected: [textNode("a")],
        },
        {
            name: "drops line breaks at the edges but keeps the ones in the middle",
            input: [
                lineBreak(),
                textNode("a"),
                lineBreak(),
                textNode("b"),
                lineBreak(),
            ],
            expected: [textNode("a"), lineBreak(), textNode("b")],
        },
        {
            name: "trim whitespace inside formatting at the edges",
            input: [textNode("  "), boldNode([textNode("  hi  ")])],
            expected: [boldNode([textNode("hi")])],
        },
        {
            name: "keep a space between two formatted parts",
            input: [
                boldNode([textNode("a")]),
                textNode(" "),
                boldNode([textNode("b")]),
            ],
            expected: [
                boldNode([textNode("a")]),
                textNode(" "),
                boldNode([textNode("b")]),
            ],
        },
        {
            name: "drop a link without children",
            input: [textNode("a"), linkNode("https://example.com", [])],
            expected: [textNode("a")],
        },
        {
            name: "drop a paragraph that only contains whitespace",
            input: [textNode("   \n  ")],
            expected: [],
        },
    ];

    it.each(cases)("should $name", ({ input, expected }) => {
        expect(normalizedChildren(...input)).toEqual(expected);
    });
});

// -----------------------------------------------------------------------------
// normalizeLessonContent: URLs
// -----------------------------------------------------------------------------

describe("normalizeLessonContent URLs", () => {
    it("should normalize a link href the same way the parser does", () => {
        expect(
            normalizedChildren(
                linkNode(" https://example.com ", [textNode("x")]),
            ),
        ).toEqual([linkNode("https://example.com/", [textNode("x")])]);
    });

    it("should keep relative URLs as they are", () => {
        expect(
            normalizedChildren(linkNode("/lessons/2", [textNode("x")])),
        ).toEqual([linkNode("/lessons/2", [textNode("x")])]);
    });

    it("should leave an unsafe URL untouched: the strict schema rejects it afterwards", () => {
        expect(
            normalizedChildren(
                linkNode("javascript:alert(1)", [textNode("x")]),
            ),
        ).toEqual([linkNode("javascript:alert(1)", [textNode("x")])]);
    });
});

// -----------------------------------------------------------------------------
// normalizeLessonContent: block rules
// -----------------------------------------------------------------------------

describe("normalizeLessonContent blocks", () => {
    it("should return an empty array for an empty document", () => {
        expect(normalizeLessonContent([])).toEqual([]);
    });

    it("should drop empty paragraphs and empty headings", () => {
        const result = normalizeLessonContent([
            paragraphOf(),
            headingOf(textNode("  ")),
            paragraphOf(textNode("kept")),
        ]);

        expect(result).toEqual([paragraphOf(textNode("kept"))]);
    });

    it("should keep the heading level", () => {
        expect(
            normalizeLessonContent([headingOf(textNode(" Title "))]),
        ).toEqual([headingOf(textNode("Title"))]);
    });

    it("should trim the alt text of an image", () => {
        const image = (alt: string): LessonBlock => ({
            type: LessonBlockType.Image,
            content: { src: "/a.png", alt },
        });

        expect(normalizeLessonContent([image("  A cat  ")])).toEqual([
            image("A cat"),
        ]);
    });

    it.each([
        ["", null],
        ["   ", null],
        [" video/mp4 ", "video/mp4"],
    ])("should normalize the video mimeType %j to %j", (mimeType, expected) => {
        const video = (type: string | null): LessonBlock => ({
            type: LessonBlockType.Video,
            content: { sources: [{ src: "/v.mp4", mimeType: type }] },
        });

        expect(normalizeLessonContent([video(mimeType)])).toEqual([
            video(expected),
        ]);
    });

    it("should drop a video without sources", () => {
        const video: LessonBlock = {
            type: LessonBlockType.Video,
            content: { sources: [] },
        };

        expect(normalizeLessonContent([video])).toEqual([]);
    });
});

describe("normalizeLessonContent code blocks", () => {
    it("should remove leading blank lines but keeps the indentation of the first real line", () => {
        const result = normalizeLessonContent([
            codeBlock("\n  \n    indented\nnext"),
        ]);

        expect(result).toEqual([codeBlock("    indented\nnext")]);
    });

    it("should trim the trailing whitespace", () => {
        expect(
            normalizeLessonContent([codeBlock("const a = 1;  \n\n  ")]),
        ).toEqual([codeBlock("const a = 1;")]);
    });

    it("should keep the blank lines and the spaces inside the code", () => {
        expect(normalizeLessonContent([codeBlock("a\n\n   b")])).toEqual([
            codeBlock("a\n\n   b"),
        ]);
    });

    it("should drop a code block that only contains whitespace", () => {
        expect(normalizeLessonContent([codeBlock("\n  \n")])).toEqual([]);
    });

    it.each([
        ["", null],
        ["  ", null],
        [" ts ", "ts"],
    ])("should normalize the language %j to %j", (language, expected) => {
        expect(normalizeLessonContent([codeBlock("x", language)])).toEqual([
            codeBlock("x", expected),
        ]);
    });
});

describe("normalizeLessonContent lists", () => {
    it("should drop empty items and keeps the others", () => {
        const result = normalizeLessonContent([
            listOf(
                [paragraphOf(textNode("one"))],
                [paragraphOf()],
                [paragraphOf(textNode("two"))],
            ),
        ]);

        expect(result).toEqual([
            listOf(
                [paragraphOf(textNode("one"))],
                [paragraphOf(textNode("two"))],
            ),
        ]);
    });

    it("shuold drop a list when every item ends up empty", () => {
        expect(normalizeLessonContent([listOf([paragraphOf()], [])])).toEqual(
            [],
        );
    });

    it("should normalize nested lists and drops the parent item if the nested list vanishes", () => {
        const nestedEmpty = listOf([paragraphOf()]);

        expect(normalizeLessonContent([listOf([nestedEmpty])])).toEqual([]);
    });
});

describe("normalizeLessonContent tables", () => {
    it("keeps an empty cell", () => {
        expect(normalizeLessonContent([tableOf([[cell()]])])).toEqual([
            tableOf([[cell()]]),
        ]);
    });

    it("should empty a cell whose only content is dropped, without dropping the cell", () => {
        const result = normalizeLessonContent([
            tableOf([[cell([paragraphOf()])]]),
        ]);

        expect(result).toEqual([tableOf([[cell()]])]);
    });

    it("should turn an empty caption into null", () => {
        expect(
            normalizeLessonContent([tableOf([[cell()]], [textNode("  ")])]),
        ).toEqual([tableOf([[cell()]], null)]);
    });

    it("should normalize a caption", () => {
        expect(
            normalizeLessonContent([
                tableOf([[cell()]], [textNode(" Caption ")]),
            ]),
        ).toEqual([tableOf([[cell()]], [textNode("Caption")])]);
    });

    it("should drop a row without cells, and a table without rows", () => {
        expect(normalizeLessonContent([tableOf([[cell()], []])])).toEqual([
            tableOf([[cell()]]),
        ]);
        expect(normalizeLessonContent([tableOf([[]])])).toEqual([]);
        expect(normalizeLessonContent([tableOf([])])).toEqual([]);
    });

    it("should keep isHeader, colSpan and rowSpan", () => {
        const spanned = { isHeader: true, colSpan: 2, rowSpan: 3, blocks: [] };

        expect(normalizeLessonContent([tableOf([[spanned]])])).toEqual([
            tableOf([[spanned]]),
        ]);
    });
});

describe("normalizeLessonContent purity", () => {
    it("should not modify its input", () => {
        const input = [
            paragraphOf(textNode("  a   b  "), boldNode([])),
            paragraphOf(),
        ];
        const snapshot = structuredClone(input);

        normalizeLessonContent(input);

        expect(input).toEqual(snapshot);
    });
});

// -----------------------------------------------------------------------------
// Drift protection: the importer and the editor must apply the same rules
// -----------------------------------------------------------------------------

describe("normalizer and parser stay in agreement", () => {
    const htmlFixtures = [
        `<h2>Introduction</h2><p>Hello   world</p>`,
        `<p>Hello <strong>world</strong> and <em>everyone</em>.</p>`,
        `<p><a href="https://example.com">Example</a><br>Another line</p>`,
        `<p><a href="javascript:alert(1)">Click</a></p>`,
        `<p>  <b> </b> spaced   out  </p>`,
        `<img src="https://example.com/image.png" alt="  Example  ">`,
        `<video><source src="https://example.com/video.mp4" type="video/mp4"></video>`,
        `<iframe src="https://example.com/embed"></iframe>`,
        `<ul><li>Parent<ol><li>Child</li></ol></li><li></li></ul>`,
        `<pre><code class="language-ts">

    const answer = 42;

</code></pre>`,
        `<table><caption>Example</caption>
            <tr><th>Name</th><td></td></tr>
            <tr><td colspan="2" rowspan="3">Wide</td></tr></table>`,
        `<table><tr><td><table><tr><td>Inner</td></tr></table></td></tr></table>`,
    ];

    it.each(htmlFixtures)(
        "should leave the parser output unchanged: %s",
        (html) => {
            const parsed = parseHtml(html);

            expect(normalizeLessonContent(parsed)).toEqual(parsed);
        },
    );

    it.each(htmlFixtures)(
        "should be idempotent on the parser output: %s",
        (html) => {
            const once = normalizeLessonContent(parseHtml(html));

            expect(normalizeLessonContent(once)).toEqual(once);
        },
    );

    it("should be idempotent on messy editor content", () => {
        const messy = [
            paragraphOf(textNode("  a   b "), boldNode([]), lineBreak()),
            codeBlock("\n\n  x  \n\n", " ts "),
            listOf([paragraphOf()], [paragraphOf(textNode(" one "))]),
            tableOf([[cell([paragraphOf()])], []], [textNode("  ")]),
        ];
        const once = normalizeLessonContent(messy);

        expect(normalizeLessonContent(once)).toEqual(once);
    });
});
