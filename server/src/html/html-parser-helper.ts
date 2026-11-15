import type { CheerioAPI } from "cheerio";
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

export function getTagName(element: CheerioSelection): string {
    return (element.prop("tagName") ?? "").toLowerCase();
}
