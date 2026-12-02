import type { CheerioAPI } from "cheerio";
import type { CheerioNode } from "./html-parser-helper";
import type { CheerioSelection } from "./html-parser-helper";
import { LessonContentUnhandledTagTypeError } from "../lessons/lessons-content/lesson-content-error";
import type { LessonInlineNode } from "../lessons/lessons-content/lesson-content-types";
import { INLINE_TAGS } from "./html-parser-types";
import { LessonInlineType } from "../lessons/lessons-content/lesson-content-enum";
import { invertTagMap } from "./html-parser-helper";
import {
    appendText,
    appendInlineNodes,
    trimInlineEdges,
} from "../lessons/lessons-content/lesson-content-normalize";
import { sanitizeUrl } from "../lessons/lessons-content/lesson-content-url";
import {
    DEFAULT_HIGHLIGHT_COLOR,
    normalizeColor,
} from "../lessons/lessons-content/lesson-content-color";

const INLINE_TAG_MAP = invertTagMap(INLINE_TAGS);

export function parseInlineContent(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): LessonInlineNode[] {
    const children = parseInlineChildren(cheerio, element);
    trimInlineEdges(children);
    return children;
}

// reads one property of a style="..." attribute: "color: red; background-color: #ff0" -> "red"
function styleProperty(element: CheerioSelection, property: string): string | null {
    const style = element.attr("style");
    if (!style) return null;
    for (const declaration of style.split(";")) {
        const colon = declaration.indexOf(":");
        if (colon === -1) continue;
        if (declaration.slice(0, colon).trim().toLowerCase() === property) {
            return declaration.slice(colon + 1).trim();
        }
    }
    return null;
}

// The colors an element gives to its text: style="color / background-color / background",
// <font color>, and the yellow of a plain <mark>. Colors that cannot be read are ignored.
function colorsOf(element: CheerioSelection, tagName: string) {
    const textColor = normalizeColor(styleProperty(element, "color") ?? element.attr("color"));
    const background =
        normalizeColor(styleProperty(element, "background-color") ?? styleProperty(element, "background")) ??
        (tagName === "mark" ? DEFAULT_HIGHLIGHT_COLOR : null);
    return { textColor, background };
}

// wraps the nodes in COLOR / HIGHLIGHT when the element gives colors (HIGHLIGHT outside)
function wrapWithColors(
    element: CheerioSelection,
    tagName: string,
    nodes: LessonInlineNode[],
): LessonInlineNode[] {
    if (nodes.length === 0) return nodes;
    const { textColor, background } = colorsOf(element, tagName);
    let wrapped = nodes;
    if (textColor) wrapped = [{ type: LessonInlineType.Color, color: textColor, children: wrapped }];
    if (background) wrapped = [{ type: LessonInlineType.Highlight, color: background, children: wrapped }];
    return wrapped;
}

export function parseInlineChildren(
    cheerio: CheerioAPI,
    parent: CheerioSelection,
) {
    return parseInlineNodes(cheerio, parent.contents().toArray());
}

export function parseInlineNodes(
    cheerio: CheerioAPI,
    nodes: readonly CheerioNode[],
): LessonInlineNode[] {
    const children: LessonInlineNode[] = [];
    for (const node of nodes) {
        if (node.type === "text") {
            appendText(children, cheerio(node).text());
            continue;
        }
        if (node.type !== "tag") continue; // comments, <script>, <style>
        if (node.name === "script" || node.name === "style") continue;

        const element = cheerio(node);
        const inlineType = INLINE_TAG_MAP.get(node.name);

        switch (inlineType) {
            case LessonInlineType.LineBreak:
                children.push({ type: inlineType });
                break;

            case LessonInlineType.Link: {
                const href = sanitizeUrl(element.attr("href"));
                const nested = parseInlineChildren(cheerio, element);
                if (href === null) {
                    appendInlineNodes(children, nested); // <a name="x">: keep the text, drop the link
                } else if (nested.length > 0) {
                    children.push({ type: inlineType, href, children: nested });
                }
                break;
            }

            case LessonInlineType.Bold:
            case LessonInlineType.Italic:
            case LessonInlineType.Code:
            case LessonInlineType.Underline:
            case LessonInlineType.Crossed: {
                const nested = parseInlineChildren(cheerio, element);
                if (nested.length > 0) {
                    // <strong style="color: red"> keeps its color too
                    children.push(
                        ...wrapWithColors(element, node.name, [{ type: inlineType, children: nested }]),
                    );
                }
                break;
            }

            // <font color>, <mark>: their meaning IS a color (read by wrapWithColors)
            case LessonInlineType.Color:
            case LessonInlineType.Highlight:
                appendInlineNodes(
                    children,
                    wrapWithColors(element, node.name, parseInlineChildren(cheerio, element)),
                );
                break;

            case undefined: // <span>, <div>... no meaning of their own: unwrap, keep the content (and its colors)
                appendInlineNodes(
                    children,
                    wrapWithColors(element, node.name, parseInlineChildren(cheerio, element)),
                );
                break;

            default:
                assertNever(inlineType);
        }
    }
    return children;
}

function assertNever(value: never): never {
    throw new LessonContentUnhandledTagTypeError(value);
}
