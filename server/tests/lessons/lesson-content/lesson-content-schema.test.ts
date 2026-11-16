import { z } from "zod";
import { describe, expect, it } from "vitest";
import {
    lessonContentSchema,
    lessonContentDraftSchema,
} from "../../../src/lessons/lessons-content/lesson-content-schema";
import {
    LessonBlockType,
    LessonInlineType,
} from "../../../src/lessons/lessons-content/lesson-content-enum";
import { parseHtml } from "../../../src/html/html-parser";
import type { LessonInlineNode } from "../../../src/lessons/lessons-content/lesson-content-types";
// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

// Returns the paths where validation failed. [] means the document is valid.
//   documentFailures(doc)  -> ["0.content.children.0.href"]
function makeHelpers(schema: z.ZodType) {
    // paths where validation failed; [] means valid
    function documentFailures(document: unknown): string[] {
        const result = schema.safeParse(document);
        return result.success
            ? []
            : result.error.issues.map((issue) =>
                  issue.path.map(String).join("."),
              );
    }

    // one block, wrapped in a one-block document so paths start at "0"
    function failures(block: unknown): string[] {
        return documentFailures([block]);
    }

    function expectValid(block: unknown) {
        expect(failures(block)).toEqual([]);
    }

    function expectDocumentValid(document: unknown) {
        expect(documentFailures(document)).toEqual([]);
    }

    return { documentFailures, failures, expectValid, expectDocumentValid };
}

const strict = makeHelpers(lessonContentSchema);
const draft = makeHelpers(lessonContentDraftSchema);
// const { documentFailures, failures, expectValid, expectDocumentValid } = strict;

function text(value: string): LessonInlineNode {
    return { type: LessonInlineType.Text, text: value };
}

function bold(...children: unknown[]) {
    return { type: LessonInlineType.Bold, children };
}

function link(href: string, ...children: unknown[]) {
    return { type: LessonInlineType.Link, href, children };
}

function paragraphOf(...children: unknown[]) {
    return { type: LessonBlockType.Paragraph, content: { children } };
}

function paragraph(value: string) {
    return paragraphOf(text(value));
}

function heading(level: unknown, ...children: unknown[]) {
    return {
        type: LessonBlockType.Heading,
        content: { level, children },
    };
}

function list(isOrdered: boolean, ...itemsBlocks: unknown[][]) {
    return {
        type: LessonBlockType.List,
        content: {
            isOrdered,
            items: itemsBlocks.map((blocks) => ({ blocks })),
        },
    };
}

function cell(blocks: unknown[] = [], overrides: object = {}) {
    return {
        isHeader: false,
        colSpan: 1,
        rowSpan: 1,
        blocks,
        ...overrides,
    };
}

function table(rows: unknown[][], caption: unknown = null) {
    return {
        type: LessonBlockType.Table,
        content: {
            caption,
            rows: rows.map((cells) => ({ cells })),
        },
    };
}

function codeBlock(content: object) {
    return {
        type: LessonBlockType.CodeBlock,
        content,
    };
}

// -----------------------------------------------------------------------------
// Valid content
// -----------------------------------------------------------------------------

describe("lessonContentSchema valid content", () => {
    const cases: { name: string; value: unknown }[] = [
        { name: "a paragraph", value: paragraph("Hello world") },
        { name: "a heading", value: heading(2, text("Introduction")) },
        {
            name: "an image",
            value: {
                type: LessonBlockType.Image,
                content: { src: "https://example.com/image.png", alt: "Image" },
            },
        },
        {
            name: "an image with an empty alt",
            value: {
                type: LessonBlockType.Image,
                content: { src: "/images/image.png", alt: "" },
            },
        },
        {
            name: "a video with several sources (null and set mimeType)",
            value: {
                type: LessonBlockType.Video,
                content: {
                    sources: [
                        {
                            src: "https://example.com/video.mp4",
                            mimeType: "video/mp4",
                        },
                        { src: "/videos/backup.webm", mimeType: null },
                    ],
                },
            },
        },
        {
            name: "an iframe",
            value: {
                type: LessonBlockType.Iframe,
                content: { src: "https://example.com/embed" },
            },
        },
        {
            name: "an ordered list",
            value: list(true, [paragraph("First")], [paragraph("Second")]),
        },
        {
            name: "a nested list",
            value: list(false, [
                paragraph("Parent"),
                list(true, [paragraph("Child")]),
            ]),
        },
        {
            name: "a code block with a language",
            value: codeBlock({
                language: "typescript",
                code: "const answer = 42;",
            }),
        },
        {
            name: "a code block without a language (null)",
            value: codeBlock({ language: null, code: "const answer = 42;" }),
        },
        {
            name: "a table with a caption",
            value: table(
                [
                    [
                        cell([paragraph("Name")], { isHeader: true }),
                        cell([paragraph("Age")], { isHeader: true }),
                    ],
                    [cell([paragraph("Alice")]), cell([paragraph("25")])],
                ],
                [text("Example table")],
            ),
        },
        {
            name: "a table with a null caption and an empty cell",
            value: table([[cell([])]]),
        },
        {
            name: "a table with cell spans",
            value: table([[cell([], { colSpan: 2, rowSpan: 100 })]]),
        },
        {
            name: "a table nested in a table cell",
            value: table([[cell([table([[cell([paragraph("Inner")])]])])]]),
        },
    ];

    it.each(cases)("accepts $name", ({ value }) => {
        strict.expectValid(value);
    });

    it("should accepts an empty document", () => {
        strict.expectDocumentValid([]);
    });
});

// -----------------------------------------------------------------------------
// Inline nodes
// -----------------------------------------------------------------------------

describe("lessonContentSchema inline content", () => {
    const cases: { name: string; node: unknown }[] = [
        { name: "plain text", node: text("Hello") },
        { name: "bold text", node: bold(text("Hello")) },
        {
            name: "italic text",
            node: { type: LessonInlineType.Italic, children: [text("Hello")] },
        },
        {
            name: "inline code",
            node: { type: LessonInlineType.Code, children: [text("x = 1")] },
        },
        {
            name: "a link",
            node: link("https://example.com", text("Example")),
        },
        {
            name: "a relative link",
            node: link("/lessons/2", text("Next lesson")),
        },
        { name: "a line break", node: { type: LessonInlineType.LineBreak } },
        {
            name: "nested formatting",
            node: bold(text("Hello "), {
                type: LessonInlineType.Italic,
                children: [text("world")],
            }),
        },
        {
            name: "formatting inside a link",
            node: link("https://example.com", bold(text("Example"))),
        },
    ];

    it.each(cases)("accepts $name", ({ node }) => {
        strict.expectValid(paragraphOf(node));
        // expect(failures(paragraphOf(node))).toEqual([]);
    });
});

// -----------------------------------------------------------------------------
// Invalid content: each case also checks WHERE the validation failed,
// so a case cannot pass because of a typo elsewhere in the test data.
// -----------------------------------------------------------------------------

describe("lessonContentSchema invalid content", () => {
    const cases: { name: string; value: unknown; path: string }[] = [
        // unknown types
        {
            name: "an unknown block type",
            value: { type: "UNKNOWN", content: {} },
            path: "0.type",
        },
        {
            name: "an unknown inline type",
            value: paragraphOf({ type: "UNKNOWN" }),
            path: "0.content.children.0.type",
        },

        // headings
        {
            name: "heading level 7",
            value: heading(7, text("Title")),
            path: "0.content.level",
        },
        {
            name: "heading level 0",
            value: heading(0, text("Title")),
            path: "0.content.level",
        },
        {
            name: "a heading level given as a string",
            value: heading("2", text("Title")),
            path: "0.content.level",
        },

        // empty collections that the parser never produces
        {
            name: "empty paragraph children",
            value: paragraphOf(),
            path: "0.content.children",
        },
        {
            name: "empty heading children",
            value: heading(2),
            path: "0.content.children",
        },
        {
            name: "empty formatting children",
            value: paragraphOf(bold()),
            path: "0.content.children.0.children",
        },
        {
            name: "an empty link",
            value: paragraphOf(link("https://example.com")),
            path: "0.content.children.0.children",
        },
        {
            name: "an empty list",
            value: list(false),
            path: "0.content.items",
        },
        {
            name: "a list item without blocks",
            value: list(false, []),
            path: "0.content.items.0.blocks",
        },
        {
            name: "a video without sources",
            value: {
                type: LessonBlockType.Video,
                content: { sources: [] },
            },
            path: "0.content.sources",
        },
        {
            name: "an empty code block",
            value: codeBlock({ language: null, code: "" }),
            path: "0.content.code",
        },
        {
            name: "a table without rows",
            value: table([]),
            path: "0.content.rows",
        },
        {
            name: "a table row without cells",
            value: table([[]]),
            path: "0.content.rows.0.cells",
        },
        {
            name: "an empty caption array (null means no caption)",
            value: table([[cell()]], []),
            path: "0.content.caption",
        },

        // cell spans
        {
            name: "colSpan 0",
            value: table([[cell([], { colSpan: 0 })]]),
            path: "0.content.rows.0.cells.0.colSpan",
        },
        {
            name: "colSpan 101",
            value: table([[cell([], { colSpan: 101 })]]),
            path: "0.content.rows.0.cells.0.colSpan",
        },
        {
            name: "a decimal colSpan",
            value: table([[cell([], { colSpan: 1.5 })]]),
            path: "0.content.rows.0.cells.0.colSpan",
        },
        {
            name: "rowSpan 101",
            value: table([[cell([], { rowSpan: 101 })]]),
            path: "0.content.rows.0.cells.0.rowSpan",
        },

        // missing keys (what JSON.stringify does to `undefined`)
        {
            name: "a code block without the language key",
            value: codeBlock({ code: "const answer = 42;" }),
            path: "0.content.language",
        },
        {
            name: "a video source without the mimeType key",
            value: {
                type: LessonBlockType.Video,
                content: {
                    sources: [{ src: "https://example.com/video.mp4" }],
                },
            },
            path: "0.content.sources.0.mimeType",
        },
        {
            name: "a table without the caption key",
            value: {
                type: LessonBlockType.Table,
                content: { rows: [{ cells: [cell()] }] },
            },
            path: "0.content.caption",
        },
        {
            name: "an image without alt",
            value: {
                type: LessonBlockType.Image,
                content: { src: "https://example.com/image.png" },
            },
            path: "0.content.alt",
        },

        // unknown properties (every object is strict)
        {
            name: "an unexpected property on a block",
            value: { ...paragraph("Hello"), unexpected: true },
            path: "0",
        },
        {
            name: "an unexpected property inside content",
            value: {
                type: LessonBlockType.Paragraph,
                content: { children: [text("Hello")], unexpected: true },
            },
            path: "0.content",
        },
        {
            name: "an unexpected property on an inline node",
            value: paragraphOf({ ...text("Hello"), unexpected: true }),
            path: "0.content.children.0",
        },
    ];

    it.each(cases)("should rejects $name", ({ value, path }) => {
        expect(strict.failures(value)).toEqual([path]);
    });
});

// -----------------------------------------------------------------------------
// Deep validation: the recursive schemas (getters) must really validate
// content nested at any depth
// -----------------------------------------------------------------------------

describe("lessonContentSchema deep validation", () => {
    it("should rejects an unsafe link buried in a list inside a table cell", () => {
        const deep = table([
            [
                cell([
                    list(false, [
                        paragraphOf(link("javascript:alert(1)", text("Click"))),
                    ]),
                ]),
            ],
        ]);

        expect(strict.failures(deep)).toEqual([
            "0.content.rows.0.cells.0.blocks.0.content.items.0.blocks.0.content.children.0.href",
        ]);
    });

    it("should rejects an empty paragraph nested in a list item", () => {
        expect(strict.failures(list(false, [paragraphOf()]))).toEqual([
            "0.content.items.0.blocks.0.content.children",
        ]);
    });

    it("should reports every problem, not just the first one", () => {
        const document = [heading(7, text("Title")), paragraphOf()];

        expect(strict.documentFailures(document)).toEqual([
            "0.content.level",
            "1.content.children",
        ]);
    });
});

// -----------------------------------------------------------------------------
// URL validation: the same rule must be wired to each of the four URL fields
// -----------------------------------------------------------------------------

describe("lessonContentSchema URL validation", () => {
    const unsafeUrls = [
        "javascript:alert(1)",
        "//evil.com/image.png",
        "",
        "data:text/html,x",
        "mailto:test@example.com",
        "ftp://example.com/file",
        "https://user:password@example.com/",
    ];

    it.each(unsafeUrls)("rejects unsafe link URL: %j", (url) => {
        expect(
            strict.failures(paragraphOf(link(url, text("Click me")))),
        ).toEqual(["0.content.children.0.href"]);
    });

    it.each(unsafeUrls)("rejects unsafe image URL: %j", (url) => {
        expect(
            strict.failures({
                type: LessonBlockType.Image,
                content: { src: url, alt: "Image" },
            }),
        ).toEqual(["0.content.src"]);
    });

    it.each(unsafeUrls)("rejects unsafe iframe URL: %j", (url) => {
        expect(
            strict.failures({
                type: LessonBlockType.Iframe,
                content: { src: url },
            }),
        ).toEqual(["0.content.src"]);
    });

    it.each(unsafeUrls)("rejects unsafe video source URL: %j", (url) => {
        expect(
            strict.failures({
                type: LessonBlockType.Video,
                content: { sources: [{ src: url, mimeType: null }] },
            }),
        ).toEqual(["0.content.sources.0.src"]);
    });

    it("should only flags the unsafe source, not the safe ones", () => {
        expect(
            strict.failures({
                type: LessonBlockType.Video,
                content: {
                    sources: [
                        { src: "https://example.com/ok.mp4", mimeType: null },
                        { src: "javascript:alert(1)", mimeType: null },
                    ],
                },
            }),
        ).toEqual(["0.content.sources.1.src"]);
    });
});

// -----------------------------------------------------------------------------
// Parser integration: whatever parseHtml produces must be a valid lesson
// -----------------------------------------------------------------------------

describe("lessonContentSchema parser integration", () => {
    const cases = [
        {
            name: "paragraphs and headings",
            html: `<h2>Introduction</h2><p>Hello world</p>`,
        },
        {
            name: "formatted inline content",
            html: `<p>Hello <strong>world</strong> and <em>everyone</em>.</p>`,
        },
        {
            name: "links and line breaks",
            html: `<p><a href="https://example.com">Example</a><br>Another line</p>`,
        },
        {
            name: "a link with an unsafe href (unwrapped by the parser)",
            html: `<p><a href="javascript:alert(1)">Click</a></p>`,
        },
        {
            name: "images",
            html: `<img src="https://example.com/image.png" alt="Example">`,
        },
        {
            name: "an image without alt",
            html: `<img src="https://example.com/image.png">`,
        },
        {
            name: "a video with <source> children",
            html: `<video><source src="https://example.com/video.mp4" type="video/mp4"></video>`,
        },
        {
            name: "a video with a direct src",
            html: `<video src="https://example.com/video.mp4"></video>`,
        },
        {
            name: "iframes",
            html: `<iframe src="https://example.com/embed"></iframe>`,
        },
        {
            name: "nested lists",
            html: `<ul><li>Parent<ol><li>Child</li></ol></li></ul>`,
        },
        {
            name: "a code block with a language",
            html: `<pre><code class="language-ts">
const answer = 42;
</code></pre>`,
        },
        {
            name: "a code block without a language",
            html: `<pre>const answer = 42;</pre>`,
        },
        {
            name: "a table with a caption",
            html: `<table><caption>Example</caption>
                <tr><th>Name</th><th>Age</th></tr>
                <tr><td>Alice</td><td>25</td></tr></table>`,
        },
        {
            name: "a table with spans and an empty cell",
            html: `<table>
                <tr><td colspan="2" rowspan="3">Wide</td><td></td></tr>
            </table>`,
        },
        {
            name: "a table nested in a table cell",
            html: `<table><tr><td>
                <table><tr><td>Inner</td></tr></table>
            </td></tr></table>`,
        },
        {
            name: "a complete lesson",
            html: `
                <h1>Introduction</h1>
                <p>Welcome to <strong>this lesson</strong>.</p>
                <img src="/images/lesson.png" alt="Lesson">
                <h2>Examples</h2>
                <ul><li>First</li><li>Second</li></ul>
                <pre><code class="language-ts">
const answer = 42;
                </code></pre>
                <table>
                    <tr><th>Term</th><th>Definition</th></tr>
                    <tr><td>AST</td><td>Abstract Syntax Tree</td></tr>
                </table>
            `,
        },
    ];

    it.each(cases)("accepts parser output for $name", ({ html }) => {
        strict.expectDocumentValid(parseHtml(html));
    });

    // A stored lesson comes back from JSON: `undefined` keys vanish,
    // so the schema must also accept what survives a JSON round trip.
    it.each(cases)(
        "accepts parser output for $name after a JSON round trip",
        ({ html }) => {
            const roundTripped = JSON.parse(JSON.stringify(parseHtml(html)));

            strict.expectDocumentValid(roundTripped);
        },
    );
});

// -----------------------------------------------------------------------------
// JSON Schema export
// -----------------------------------------------------------------------------

describe("lessonContentSchema JSON Schema export", () => {
    it("should exports a JSON schema without throwing", () => {
        expect(() => z.toJSONSchema(lessonContentSchema)).not.toThrow();
    });
});

describe("draft schema", () => {
    // -------------------------------------------------------------------------
    // Things the normalizer will fix: strict rejects them, draft must accept them
    // -------------------------------------------------------------------------

    const relaxedCases: { name: string; value: unknown }[] = [
        { name: "empty paragraph children", value: paragraphOf() },
        { name: "empty heading children", value: heading(2) },
        { name: "empty formatting children", value: paragraphOf(bold()) },
        {
            name: "an empty link",
            value: paragraphOf(link("https://example.com")),
        },
        { name: "an empty list", value: list(false) },
        { name: "a list item without blocks", value: list(false, []) },
        {
            name: "a video without sources",
            value: { type: LessonBlockType.Video, content: { sources: [] } },
        },
        {
            name: "an empty code block",
            value: codeBlock({ language: null, code: "" }),
        },
        { name: "a table without rows", value: table([]) },
        { name: "a table row without cells", value: table([[]]) },
        { name: "an empty caption array", value: table([[cell()]], []) },
    ];
    it.each(relaxedCases)("accepts $name (strict rejects it)", ({ value }) => {
        expect(draft.expectValid(value));
        expect(strict.failures(value)).not.toEqual([]); // proves draft and strict really differ
    });

    const unsafeUrls = ["javascript:alert(1)", "//evil.com/image.png", ""];
    it.each(unsafeUrls)(
        "accepts the unsafe URL %j on all four URL fields",
        (url) => {
            const blocks = [
                paragraphOf(link(url, text("Click"))),
                { type: LessonBlockType.Image, content: { src: url, alt: "" } },
                { type: LessonBlockType.Iframe, content: { src: url } },
                {
                    type: LessonBlockType.Video,
                    content: { sources: [{ src: url, mimeType: null }] },
                },
            ];

            for (const block of blocks) {
                expect(draft.expectValid(block));
                expect(strict.failures(block)).not.toEqual([]);
            }
        },
    );
    // -------------------------------------------------------------------------
    // Structure: draft is relaxed, not lawless. These must still be rejected,
    // at the same path as the strict schema.
    // -------------------------------------------------------------------------

    const structuralCases: { name: string; value: unknown; path: string }[] = [
        {
            name: "an unknown block type",
            value: { type: "UNKNOWN", content: {} },
            path: "0.type",
        },
        {
            name: "an unknown inline type",
            value: paragraphOf({ type: "UNKNOWN" }),
            path: "0.content.children.0.type",
        },
        {
            name: "heading level 7",
            value: heading(7, text("Title")),
            path: "0.content.level",
        },
        {
            name: "colSpan 0",
            value: table([[cell([], { colSpan: 0 })]]),
            path: "0.content.rows.0.cells.0.colSpan",
        },
        {
            name: "rowSpan 101",
            value: table([[cell([], { rowSpan: 101 })]]),
            path: "0.content.rows.0.cells.0.rowSpan",
        },
        {
            name: "a code block without the language key",
            value: codeBlock({ code: "const answer = 42;" }),
            path: "0.content.language",
        },
        {
            name: "an image without alt",
            value: {
                type: LessonBlockType.Image,
                content: { src: "https://example.com/image.png" },
            },
            path: "0.content.alt",
        },
        {
            name: "an unexpected property on a block",
            value: { ...paragraph("Hello"), unexpected: true },
            path: "0",
        },
        {
            name: "a non-string URL",
            value: {
                type: LessonBlockType.Iframe,
                content: { src: 42 },
            },
            path: "0.content.src",
        },
    ];

    it.each(structuralCases)("still rejects $name", ({ value, path }) => {
        expect(draft.failures(value)).toEqual([path]);
    });

    it.each([{}, null, "text", 42])(
        "rejects a root that is not an array: %j",
        (root) => {
            const result = lessonContentDraftSchema.safeParse(root);
            expect(result.success).toBe(false);
        },
    );

    // -------------------------------------------------------------------------
    // Valid content must stay valid
    // -------------------------------------------------------------------------

    it("should accepts an empty document (the service rejects it later)", () => {
        expect(lessonContentDraftSchema.safeParse([]).success).toBe(true);
    });

    it("should accepts empty cell blocks", () => {
        expect(draft.failures(table([[cell([])]]))).toEqual([]);
    });

    it("should accepts a normal lesson", () => {
        const lesson = [
            heading(1, text("Title")),
            paragraphOf(text("Hello "), bold(text("world"))),
            list(false, [paragraph("One")], [paragraph("Two")]),
        ];
        expect(lessonContentDraftSchema.safeParse(lesson).success).toBe(true);
    });

    it("should accepts what parseHtml produces", () => {
        const html = `
            <h1>Introduction</h1>
            <p>Welcome to <strong>this lesson</strong>.</p>
            <ul><li>First</li><li>Second</li></ul>
            <table><tr><th>Term</th></tr><tr><td></td></tr></table>
        `;
        expect(
            lessonContentDraftSchema.safeParse(parseHtml(html)).success,
        ).toBe(true);
    });

    // -------------------------------------------------------------------------
    // Deep validation: the relaxed schema must still look inside nested content
    // -------------------------------------------------------------------------

    it("should still rejects a bad heading level buried in a list inside a table cell", () => {
        const deep = table([[cell([list(false, [heading(9, text("Oops"))])])]]);

        expect(draft.failures(deep)).toEqual([
            "0.content.rows.0.cells.0.blocks.0.content.items.0.blocks.0.content.level",
        ]);
    });

    it("should exports a JSON schema without throwing", () => {
        expect(() => z.toJSONSchema(lessonContentDraftSchema)).not.toThrow();
    });
});
