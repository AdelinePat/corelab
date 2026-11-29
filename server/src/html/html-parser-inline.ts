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

const INLINE_TAG_MAP = invertTagMap(INLINE_TAGS);

export function parseInlineContent(
    cheerio: CheerioAPI,
    element: CheerioSelection,
): LessonInlineNode[] {
    const children = parseInlineChildren(cheerio, element);
    trimInlineEdges(children);
    return children;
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
            case LessonInlineType.Code: {
                const nested = parseInlineChildren(cheerio, element);
                if (nested.length > 0) {
                    children.push({ type: inlineType, children: nested });
                }
                break;
            }

            case undefined: // <span>, <div>... no meaning of their own: unwrap, keep the content
                appendInlineNodes(
                    children,
                    parseInlineChildren(cheerio, element),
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
