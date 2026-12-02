import {
    LessonBlockType,
    LessonInlineType,
} from "./lesson-content-enum";

import type {
    LessonInlineNode,
    LessonBlock,
    LessonContent
} from "./lesson-content-types";
import { sanitizeUrl } from "./lesson-content-url";
import { normalizeColor } from "./lesson-content-color";
import { LessonContentUnhandledTagTypeError } from "./lesson-content-error";

function collapseWhitespace(text: string): string {
    return text.replace(/[ \t\n\r\f]+/g, " "); 
}

export function appendText(nodes: LessonInlineNode[], text: string): void {
    if (!text) return;

    const previous = nodes[nodes.length - 1];
    if (previous?.type === LessonInlineType.Text) {
        previous.text = collapseWhitespace(previous.text + text);
        return;
    }
    nodes.push({ type: LessonInlineType.Text, text: collapseWhitespace(text) });
}

export function appendInlineNodes(
    target: LessonInlineNode[],
    nodes: LessonInlineNode[],
): void {
    for (const node of nodes) {
        if (node.type === LessonInlineType.Text) {
            appendText(target, node.text ?? "");
        } else {
            target.push(node);
        }
    }
}

function trimStart(nodes: LessonInlineNode[]): void {
    while (true) {
        const first = nodes[0];
        if (first === undefined) return;

        if (first.type === LessonInlineType.LineBreak) {
            nodes.shift();
            continue;
        }

        if (first.type === LessonInlineType.Text) {
            // first.text = first.text.trimStart();
            first.text = first.text.replace(/^[ \t\n\r\f]+/, "");
            if (first.text !== "") return;
        } else {
            trimStart(first.children); // only the LEFT side goes down
            if (first.children.length > 0) return;
        }

        nodes.shift(); // it became empty: drop it and look at the next one
    }
}

function trimEnd(nodes: LessonInlineNode[]): void {
    while (true) {
        const last = nodes[nodes.length - 1];
        if (last === undefined) return;

        if (last.type === LessonInlineType.LineBreak) {
            nodes.pop();
            continue;
        }

        if (last.type === LessonInlineType.Text) {
            // last.text = last.text.trimEnd();
            last.text = last.text.replace(/[ \t\n\r\f]+$/, "");
            if (last.text !== "") return;
        } else {
            trimEnd(last.children); // only the RIGHT side goes down
            if (last.children.length > 0) return;
        }

        nodes.pop();
    }
}

export function trimInlineEdges(nodes: LessonInlineNode[]): void {
    trimStart(nodes);
    trimEnd(nodes);
}

function safeUrl(url: string): string {
    return sanitizeUrl(url) ?? url;
}
// unsafe URLs are left as-is on purpose: the strict schema rejects them afterwards

function assertNever(value: never): never {
    throw new LessonContentUnhandledTagTypeError(value)
}

// recursive, no edge trimming here
function normalizeInlineNodes(nodes: LessonInlineNode[]): LessonInlineNode[] {
    const out: LessonInlineNode[] = [];

    for (const node of nodes) {
        switch (node.type) {
            case LessonInlineType.Text:
                appendText(out, node.text); // collapses, merges, skips ""
                break;

            case LessonInlineType.LineBreak:
                out.push({ type: node.type });
                break;

            case LessonInlineType.Link: {
                const children = normalizeInlineNodes(node.children);
                if (children.length > 0) {
                    out.push({ type: node.type, href: safeUrl(node.href), children });
                }
                break;
            }

            case LessonInlineType.Bold:
            case LessonInlineType.Italic:
            case LessonInlineType.Code:
            case LessonInlineType.Underline:
            case LessonInlineType.Crossed: {
                const children = normalizeInlineNodes(node.children);
                if (children.length > 0) out.push({ type: node.type, children });
                break;
            }

            case LessonInlineType.Color:
            case LessonInlineType.Highlight: {
                const children = normalizeInlineNodes(node.children);
                if (children.length > 0) {
                    // "#F00" -> "#ff0000"; a color that is not one stays as-is: the strict schema rejects it
                    const color = normalizeColor(node.color) ?? node.color;
                    out.push({ type: node.type, color, children });
                }
                break;
            }

            default:
                assertNever(node);
        }
    }
    return out;
}

// called once per paragraph / heading / caption
function normalizeInlineContent(nodes: LessonInlineNode[]): LessonInlineNode[] {
    const out = normalizeInlineNodes(nodes);
    trimInlineEdges(out);
    return out;
}

const blankToNull = (value: string | null): string | null => {
    const trimmed = (value ?? "").trim();
    return trimmed === "" ? null : trimmed;
};

function normalizeBlock(block: LessonBlock): LessonBlock[] {
    switch (block.type) {
        case LessonBlockType.Paragraph: {
            const children = normalizeInlineContent(block.content.children);
            return children.length > 0 ? [{ type: block.type, content: { children } }] : [];
        }

        case LessonBlockType.Heading: {
            const children = normalizeInlineContent(block.content.children);
            return children.length > 0
                ? [{ type: block.type, content: { level: block.content.level, children } }]
                : [];
        }

        case LessonBlockType.Image:
            return [{
                type: block.type,
                content: { src: safeUrl(block.content.src), alt: block.content.alt.trim() },
            }];

        case LessonBlockType.Video: {
            const sources = block.content.sources.map((s) => ({
                src: safeUrl(s.src),
                mimeType: blankToNull(s.mimeType),
            }));
            return sources.length > 0 ? [{ type: block.type, content: { sources } }] : [];
        }

        case LessonBlockType.Iframe:
            return [{ type: block.type, content: { src: safeUrl(block.content.src) } }];

        case LessonBlockType.CodeBlock: {
            const code = block.content.code
                .replace(/^(?:[ \t]*\n)+/, "") // same rule as the parser
                .trimEnd();
            if (code === "") return [];
            return [{
                type: block.type,
                content: { language: blankToNull(block.content.language), code },
            }];
        }

        case LessonBlockType.List: {
            const items = block.content.items
                .map((item) => ({ blocks: normalizeBlocks(item.blocks) }))
                .filter((item) => item.blocks.length > 0);
            return items.length > 0
                ? [{ type: block.type, content: { isOrdered: block.content.isOrdered, items } }]
                : [];
        }

        case LessonBlockType.Table: {
            const rows = block.content.rows
                .map((row) => ({
                    cells: row.cells.map((cell) => ({
                        ...cell, // isHeader, colSpan, rowSpan: zod validates them
                        blocks: normalizeBlocks(cell.blocks), // may be []
                    })),
                }))
                .filter((row) => row.cells.length > 0);
            if (rows.length === 0) return [];

            const caption = block.content.caption
                ? normalizeInlineContent(block.content.caption)
                : [];
            return [{
                type: block.type,
                content: { caption: caption.length > 0 ? caption : null, rows },
            }];
        }

        default:
            return assertNever(block);
    }
}

function normalizeBlocks(blocks: LessonBlock[]): LessonBlock[] {
    return blocks.flatMap(normalizeBlock);
}

export function normalizeLessonContent(content: LessonContent): LessonContent {
    return normalizeBlocks(content);
}