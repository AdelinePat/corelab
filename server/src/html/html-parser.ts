import * as cheerioLibrary from "cheerio";
import { HtmlParseError } from "./html-parser-error";
import type { HtmlDocument } from "./html-parser-types";

import { parseBlocks } from "./html-parser-block";

export function parseHtml(htmlContent: string): HtmlDocument {
    try {
        const cheerio = cheerioLibrary.load(htmlContent);
        return parseBlocks(cheerio, cheerio("body"));
    } catch (error) {
        if (error instanceof HtmlParseError) {
            throw error;
        }

        throw new HtmlParseError(undefined, { cause: error });
    }
}
