import type { CheerioAPI } from "cheerio";
import type { LessonInlineNode } from "../lessons/lessons-content/lesson-content-types";
import { LessonInlineType } from "../lessons/lessons-content/lesson-content-enum";
import { HtmlTagDuplicatedError } from "./html-parser-error";

export type CheerioSelection = ReturnType<CheerioAPI>;
export type CheerioNode = ReturnType<CheerioSelection["contents"]>[number];

export function invertTagMap<T extends string>(
    tags: Record<T, readonly string[]>,
): Map<string, T> {
    const map = new Map<string, T>();
    for (const [type, names] of Object.entries(tags) as [
        T,
        readonly string[],
    ][]) {
        for (const name of names) {
            if (map.has(name)) throw new HtmlTagDuplicatedError(name);
            map.set(name, type);
        }
    }
    return map;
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

// SUGGESTED BY CLAUDE

// HTML collapses ASCII whitespace only; \u00a0 (nbsp) must survive
const collapseWhitespace = (text: string) => text.replace(/[ \t\n\r\f]+/g, " ");

export function appendText(nodes: LessonInlineNode[], text: string): void {
    if (!text) return;

    const previous = nodes[nodes.length - 1];
    if (previous?.type === LessonInlineType.Text) {
        previous.text = collapseWhitespace(previous.text + text);
        return;
    }
    nodes.push({ type: LessonInlineType.Text, text: collapseWhitespace(text) });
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

export function getTagName(element: CheerioSelection): string {
    return (element.prop("tagName") ?? "").toLowerCase();
}
