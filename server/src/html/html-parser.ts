import * as cheerioLibrary from "cheerio";
import type { CheerioAPI } from "cheerio";
import { HtmlParseError } from "./html-parser-error";
import {
    HtmlBlockType,
    HtmlInlineType,
    type HtmlBlockNode,
    type HtmlDocument,
    type HtmlInlineNode,
} from "./html-parser-types";

type CheerioSelection = ReturnType<CheerioAPI>;

/**
 * Parses HTML lesson content into a structured AST.
 *
 * @param htmlContent - Raw HTML input string.
 * @returns The parsed HTML document.
 */
export function parseHtml(htmlContent: string): HtmlDocument {
    try {
        const cheerio = cheerioLibrary.load(htmlContent);
        const document: HtmlDocument = [];

        cheerio("body")
            .find("p, h1, h2, h3, h4, h5, h6, img, video, iframe, ul, ol, li")
            .each((_, element) => {
                const tagName = element.tagName.toLowerCase();
                const selection = cheerio(element);

                if (
                    (tagName === "ul" || tagName === "ol") &&
                    selection.parents("ul, ol").length > 0
                ) {
                    return;
                }

                if (
                    tagName === "li" &&
                    selection.parents("ul, ol").length > 0
                ) {
                    return;
                }

                if (selection.parents("li").length > 0) {
                    return;
                }

                if (tagName === "img") {
                    document.push({
                        type: HtmlBlockType.IMAGE,
                        content: {
                            src: sanitizeUrl(selection.attr("src") ?? ""),
                            alt: selection.attr("alt") ?? "",
                        },
                    });
                    return;
                }

                if (tagName === "video" || tagName === "iframe") {
                    document.push({
                        type: HtmlBlockType.VIDEO,
                        content: {
                            src: sanitizeUrl(selection.attr("src") ?? ""),
                        },
                    });
                    return;
                }

                if (tagName === "ul" || tagName === "ol") {
                    const items: HtmlInlineNode[][] = [];
                    selection.children("li").each((__, item) => {
                        const itemChildren = parseInlineChildren(
                            cheerio,
                            cheerio(item),
                        );
                        trimInlineEdges(itemChildren);
                        items.push(itemChildren);
                    });
                    document.push({
                        type: HtmlBlockType.LIST,
                        content: { items },
                    });
                    return;
                }

                if (tagName === "li") {
                    const itemChildren = parseInlineChildren(
                        cheerio,
                        selection,
                    );
                    trimInlineEdges(itemChildren);
                    document.push({
                        type: HtmlBlockType.LIST,
                        content: { items: [itemChildren] },
                    });
                    return;
                }

                const children = parseInlineChildren(cheerio, selection);
                trimInlineEdges(children);

                if (tagName === "p") {
                    document.push({
                        type: HtmlBlockType.PARAGRAPH,
                        content: { children },
                    });
                    return;
                }

                const level = getHeadingLevel(tagName);
                if (level !== undefined) {
                    document.push({
                        type: HtmlBlockType.HEADING,
                        content: { level, children },
                    });
                }
            });

        return document;
    } catch (error) {
        throw new HtmlParseError("Failed to parse HTML content", {
            cause: error,
        });
    }
}

function parseInlineChildren(
    cheerio: CheerioAPI,
    parent: CheerioSelection,
): HtmlInlineNode[] {
    const children: HtmlInlineNode[] = [];

    parent.contents().each((_, node) => {
        const nodeSelection = cheerio(node);

        if (node.type === "text") {
            appendText(children, nodeSelection.text());
            return;
        }

        if (node.type !== "tag" || node.name === "ul" || node.name === "ol") {
            return;
        }

        const inlineType = getInlineType(node.name);
        const nestedChildren = parseInlineChildren(cheerio, nodeSelection);

        if (inlineType === HtmlInlineType.LINK) {
            children.push({
                type: inlineType,
                href: sanitizeUrl(nodeSelection.attr("href") ?? ""),
                children: nestedChildren,
            });
        } else if (inlineType !== undefined) {
            children.push({ type: inlineType, children: nestedChildren });
        } else {
            appendInlineNodes(children, nestedChildren);
        }
    });

    return children;
}

function getInlineType(
    tagName: string,
): Exclude<HtmlInlineType, HtmlInlineType.TEXT> | undefined {
    switch (tagName) {
        case "a":
            return HtmlInlineType.LINK;
        case "strong":
        case "b":
            return HtmlInlineType.BOLD;
        case "em":
        case "i":
            return HtmlInlineType.ITALIC;
        case "code":
            return HtmlInlineType.CODE;
        default:
            return undefined;
    }
}

function appendInlineNodes(
    target: HtmlInlineNode[],
    nodes: HtmlInlineNode[],
): void {
    for (const node of nodes) {
        if (node.type === HtmlInlineType.TEXT) {
            appendText(target, node.text ?? "");
        } else {
            target.push(node);
        }
    }
}

function appendText(nodes: HtmlInlineNode[], text: string): void {
    if (!text) {
        return;
    }

    const previous = nodes[nodes.length - 1];
    if (previous?.type === HtmlInlineType.TEXT) {
        previous.text = `${previous.text ?? ""}${text}`;
        return;
    }

    nodes.push({ type: HtmlInlineType.TEXT, text });
}

function trimInlineEdges(nodes: HtmlInlineNode[]): void {
    const first = nodes[0];
    if (first?.type === HtmlInlineType.TEXT) {
        first.text = (first.text ?? "").trimStart();
        if (!first.text) {
            nodes.shift();
        }
    } else if (first?.children) {
        trimInlineEdges(first.children);
    }

    const last = nodes[nodes.length - 1];
    if (last?.type === HtmlInlineType.TEXT) {
        last.text = (last.text ?? "").trimEnd();
        if (!last.text) {
            nodes.pop();
        }
    } else if (last?.children) {
        trimInlineEdges(last.children);
    }
}

function sanitizeUrl(urlString: string): string {
    const url = urlString.trim();
    if (!url) {
        return "";
    }

    if (/[\u0000-\u001f\u007f\\]/.test(url)) {
        return "unsafe:";
    }

    if (url.startsWith("/") && !url.startsWith("//")) {
        return url;
    }

    if (url.startsWith("./")) {
        return url;
    }

    try {
        const parsedUrl = new URL(url);
        if (
            (parsedUrl.protocol === "http:" ||
                parsedUrl.protocol === "https:") &&
            parsedUrl.hostname &&
            !parsedUrl.username &&
            !parsedUrl.password
        ) {
            return parsedUrl.href;
        }
    } catch {
        return "unsafe:";
    }

    return "unsafe:";
}

function getHeadingLevel(
    tagName: string,
): HtmlBlockNode["content"]["level"] | undefined {
    switch (tagName) {
        case "h1":
            return 1;
        case "h2":
            return 2;
        case "h3":
            return 3;
        case "h4":
            return 4;
        case "h5":
            return 5;
        case "h6":
            return 6;
        default:
            return undefined;
    }
}
