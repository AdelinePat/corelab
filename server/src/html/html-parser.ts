import * as cheerio from 'cheerio';
import type { HtmlDocument } from './html-parser.types';
import { HtmlParseError } from './html-parser.error';

/**
 * Parses a raw HTML string into a structured node list (AST).
 *
 * @param htmlContent - Raw HTML input string
 * @returns HtmlDocument - Abstract Syntax Tree representing the HTML structure
 */
export function parseHtml(htmlContent: string): HtmlDocument {
  try {
    const $ = cheerio.load(htmlContent);
    const document: HtmlDocument = [];

    // Supported HTML elements will be converted to document nodes here.

    return document;
  } catch (error) {
    throw new HtmlParseError('Failed to parse HTML content', { cause: error });
  }
}