import * as cheerio from 'cheerio';
import type { HtmlBlockNode, HtmlDocument } from './html-parser.types';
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

    // Cheerio returns matching blocks and media in source order.
    $('body').find('p, h1, h2, h3, h4, h5, h6, img, video, iframe').each((_, element) => {
      const tagName = element.tagName.toLowerCase();

      if (tagName === 'img') {
        document.push({
          type: 'image',
          src: $(element).attr('src') ?? '',
          alt: $(element).attr('alt') ?? '',
        });
        return;
      }

      if (tagName === 'video' || tagName === 'iframe') {
        document.push({
          type: 'video',
          src: $(element).attr('src') ?? '',
        });
        return;
      }

      // Inline markup is flattened to text in this first parsing step.
      const text = $(element).text().trim();
      const children = text ? [{ type: 'text' as const, text }] : [];

      if (tagName === 'p') {
        document.push({ type: 'paragraph', children });
        return;
      }

      const level = getHeadingLevel(tagName);
      if (level !== undefined) {
        document.push({ type: 'heading', level, children });
      }
    });

    return document;
  } catch (error) {
    throw new HtmlParseError('Failed to parse HTML content', { cause: error });
  }
}

// Converts heading tags to the numeric level required by the document type.
function getHeadingLevel(tagName: string): Extract<HtmlBlockNode, { type: 'heading' }>['level'] | undefined {
  switch (tagName) {
    case 'h1':
      return 1;
    case 'h2':
      return 2;
    case 'h3':
      return 3;
    case 'h4':
      return 4;
    case 'h5':
      return 5;
    case 'h6':
      return 6;
    default:
      return undefined;
  }
}
