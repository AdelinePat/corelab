import type { CheerioAPI } from "cheerio";
import type { CheerioSelection, CheerioNode } from "./html-parser-helper";
import { HtmlParseError } from "./html-parser-error";
import { HEADING_LEVEL_BY_TAG, LIST_ORDERED_BY_TAG } from "./html-parser-types";
import type {
    HtmlBlockNode,
    HtmlListItem,
    HtmlVideoSource,
    HtmlTableCell,
    HtmlTableRow,
    HtmlInlineNode,
} from "./html-parser-types";
import { HtmlBlockType, BLOCK_TAGS } from "./html-parser-types";

import {
    sanitizeUrl,
    invertTagMap,
    trimInlineEdges,
    getTagName,
} from "./html-parser-helper";
import { parseInlineContent, parseInlineNodes } from "./html-parser-inline";

const MAX_TABLE_SPAN = 100;

type BlockHandler = (
    cheerio: CheerioAPI,
    element: CheerioSelection,
) => HtmlBlockNode[];

export const BLOCK_TAG_MAP = invertTagMap(BLOCK_TAGS);

const BLOCK_SELECTOR = [...BLOCK_TAG_MAP.keys()].join(", ");

function containsBlocks(element: CheerioSelection): boolean {
    return element.find(BLOCK_SELECTOR).length > 0;
}

export const BLOCK_HANDLERS: Record<HtmlBlockType, BlockHandler> = {
    [HtmlBlockType.Paragraph]: parseParagraph,
    [HtmlBlockType.Heading]: parseHeading,
    [HtmlBlockType.Image]: parseImage,
    [HtmlBlockType.Video]: parseVideo,
    [HtmlBlockType.Iframe]: parseIframe,
    [HtmlBlockType.List]: parseList,
    [HtmlBlockType.CodeBlock]: parseCodeBlock,
    [HtmlBlockType.Table]: parseTable,
};

function flushRun(
    cheerio: CheerioAPI,
    blocks: HtmlBlockNode[],
    run: CheerioNode[],
) {
    const children = parseInlineNodes(cheerio, run);
    trimInlineEdges(children);
    if (children.length > 0) {
        blocks.push({ type: HtmlBlockType.Paragraph, content: { children } });
    }
    run.length = 0;
}

export function parseBlocks(
    cheerio: CheerioAPI,
    parent: CheerioSelection,
): HtmlBlockNode[] {
    const blocks: HtmlBlockNode[] = [];
    const run: CheerioNode[] = []; // loose content waiting to become a paragraph

    parent.contents().each((_, node) => {
        if (node.type === "text") {
            run.push(node);
            return;
        }
        if (node.type !== "tag") return;
        if (node.name === "script" || node.name === "style") return;

        const type = BLOCK_TAG_MAP.get(node.name);
        const element = cheerio(node);

        if (type !== undefined) {
            flushRun(cheerio, blocks, run);
            blocks.push(...BLOCK_HANDLERS[type](cheerio, element));
        } else if (containsBlocks(element)) {
            flushRun(cheerio, blocks, run);
            blocks.push(...parseBlocks(cheerio, element)); //  container: unwrap ==> div, section, span...
        } else {
            run.push(node); // <b>, <a>, <span>, <div>Hello</div>: loose content
        }
    });
    flushRun(cheerio, blocks, run);

    return blocks;
}

function parseParagraph(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): HtmlBlockNode[] {
    const children = parseInlineContent(cheerio, element);
    if (children.length === 0) return []; // <p></p> or <p> </p>: spacing noise, dropped

    return [
        {
            type: HtmlBlockType.Paragraph,
            content: { children },
        },
    ];
}

function parseHeading(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): HtmlBlockNode[] {
    const tagName = getTagName(element);
    const level = HEADING_LEVEL_BY_TAG.get(tagName);
    if (level === undefined) {
        throw new HtmlParseError(`<${tagName}> is not a heading tag`);
    }

    const children = parseInlineContent(cheerio, element);
    if (children.length === 0) return []; // <p></p> or <p> </p>: spacing noise, dropped

    return [
        {
            type: HtmlBlockType.Heading,
            content: { level, children },
        },
    ];
}

function parseImage(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): HtmlBlockNode[] {
    const src = sanitizeUrl(element.attr("src"));
    if (src === null) return [];

    const alt = (element.attr("alt") ?? "").trim();
    return [
        {
            type: HtmlBlockType.Image,
            content: {
                src,
                alt,
            },
        },
    ];
}

function setVideoSources(
    cheerio: CheerioAPI,
    element: CheerioSelection,
    sources: HtmlVideoSource[],
): void {
    element.children("source").each((_, child) => {
        const source = cheerio(child);
        const src = sanitizeUrl(source.attr("src"));
        if (src === null) return; // unsafe or missing: skip this one, keep the others

        const mimeType = (source.attr("type") ?? "").trim();
        sources.push({ src, mimeType: mimeType === "" ? null : mimeType });
    });
}

function parseVideo(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): HtmlBlockNode[] {
    const direct = sanitizeUrl(element.attr("src"));
    if (direct !== null) {
        return [
            {
                type: HtmlBlockType.Video,
                content: { sources: [{ src: direct, mimeType: null }] },
            },
        ];
    }

    const sources: HtmlVideoSource[] = [];
    setVideoSources(cheerio, element, sources);
    if (sources.length === 0) return [];
    return [{ type: HtmlBlockType.Video, content: { sources } }];
}

function parseIframe(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): HtmlBlockNode[] {
    const src = sanitizeUrl(element.attr("src"));
    if (src === null) return [];
    return [{ type: HtmlBlockType.Iframe, content: { src } }];
}

function parseList(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): HtmlBlockNode[] {
    const tagName = getTagName(element);
    const isOrdered = LIST_ORDERED_BY_TAG.get(tagName);
    if (isOrdered === undefined) {
        throw new HtmlParseError(`<${tagName}> is not a list tag`);
    }

    const items: HtmlListItem[] = [];
    element.children("li").each((_, li) => {
        const blocks = parseBlocks(cheerio, cheerio(li));
        if (blocks.length > 0) items.push({ blocks }); // empty <li></li>: dropped
    });

    if (items.length === 0) return [];

    return [{ type: HtmlBlockType.List, content: { isOrdered, items } }];
}

const LANGUAGE_CLASS_PREFIXES = ["language-", "lang-"];

function readLanguage(element: CheerioSelection): string | null {
    const classNames = (element.attr("class") ?? "").split(/\s+/);
    for (const className of classNames) {
        for (const prefix of LANGUAGE_CLASS_PREFIXES) {
            if (
                className.startsWith(prefix) &&
                className.length > prefix.length
            ) {
                return className.slice(prefix.length);
            }
        }
    }
    return null;
}

function parseCodeBlock(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): HtmlBlockNode[] {
    const language =
        readLanguage(element.children("code").first()) ?? readLanguage(element);

    // blank lines at the start and whitespace at the end are noise,
    // but the indentation of the first real line must survive
    const code = element
        .text()
        .replace(/^(?:[ \t]*\n)+/, "")
        .trimEnd();
    if (code === "") return [];

    return [{ type: HtmlBlockType.CodeBlock, content: { language, code } }];
}

// table

function parseTableRow(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): HtmlTableRow | null {
    const cells: HtmlTableCell[] = [];

    element.children("th, td").each((_, cell) => {
        cells.push(parseTableCell(cheerio, cheerio(cell)));
    });

    if (cells.length === 0) return null;

    return { cells };
}

function parseTableSpanDimension(
    element: CheerioSelection,
    attribute: "colspan" | "rowspan",
): number {
    const rawValue = element.attr(attribute);

    if (rawValue === undefined) return 1;

    const value = Number(rawValue);

    if (!Number.isSafeInteger(value) || value < 1) {
        return 1;
    }

    return Math.min(value, MAX_TABLE_SPAN);
}

function parseTableCell(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): HtmlTableCell {
    const tagName = getTagName(element);

    return {
        isHeader: tagName === "th",
        colSpan: parseTableSpanDimension(element, "colspan"),
        rowSpan: parseTableSpanDimension(element, "rowspan"),
        blocks: parseBlocks(cheerio, element),
    };
}

function collectRows(
    cheerio: CheerioAPI,
    parent: CheerioSelection,
    rows: HtmlTableRow[],
): void {
    parent.children().each((_, child) => {
        const childElement = cheerio(child);
        const tagName = getTagName(childElement);

        // Do not collect rows from nested tables.
        if (tagName === "table") return;

        if (tagName === "tr") {
            const row = parseTableRow(cheerio, childElement);

            if (row !== null) {
                rows.push(row);
            }

            return;
        }

        collectRows(cheerio, childElement, rows);
    });
}

function parseTable(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): HtmlBlockNode[] {
    const captionElement = element.children("caption").first();
    let caption: HtmlInlineNode[] | null = null;

    if (captionElement.length > 0) {
        const children = parseInlineContent(cheerio, captionElement);

        if (children.length > 0) {
            caption = children;
        }
    }
    const rows: HtmlTableRow[] = [];
    collectRows(cheerio, element, rows);
    if (rows.length === 0) return [];

    return [
        {
            type: HtmlBlockType.Table,
            content: {
                caption,
                rows,
            },
        },
    ];
}
