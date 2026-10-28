import * as cheerioLibrary from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import type { HtmlBlockNode, HtmlDocument, HtmlInlineNode } from './html-parser-types';
import { HtmlParseError } from './html-parser-error';

type CheerioSelection = ReturnType<CheerioAPI>;

/**
 * Parses a raw HTML string into a structured node list (AST).
 *
 * @param htmlContent - Raw HTML input string
 * @returns HtmlDocument - Abstract Syntax Tree representing the HTML structure
 */
export function parseHtml(htmlContent: string): HtmlDocument {
  try {
    const cheerio = cheerioLibrary.load(htmlContent);
    const document: HtmlDocument = [];

    // Cheerio returns matching blocks and media in source order.
    // TODO : add tag <a> <strong> | <b> , <em> | <i>, <li> , <table> and children, <figure>, <figcaption>, <code>, <button>, <aside>, <article>
    cheerio('body').find('p, h1, h2, h3, h4, h5, h6, img, video, iframe').each((_, element) => {
      const tagName = element.tagName.toLowerCase();

      if (tagName === 'img') {
        document.push({
          type: 'image',
          src: sanitizeUrl(cheerio(element).attr('src') ?? ''),
          alt: cheerio(element).attr('alt') ?? '',
        });
        return;
      }

      if (tagName === 'video' || tagName === 'iframe') {
        document.push({
          type: 'video',
          src: sanitizeUrl(cheerio(element).attr('src') ?? ''),
        });
        return;
      }

      const children = parseInlineChildren(cheerio, cheerio(element));
      trimInlineEdges(children);

      if (tagName === 'p') {
        document.push({ type: 'paragraph', children });
        return;
      }

      const level = getHeadingLevel(tagName);
      if (level !== undefined) {
        document.push({ type: 'heading', level, children });
      } // TODO translante out of range heading into p and strong or something
    });

    return document;
  } catch (error) {
    throw new HtmlParseError('Failed to parse HTML content', { cause: error });
  }
}

function parseInlineChildren(cheerio: CheerioAPI, parent: CheerioSelection): HtmlInlineNode[] {
  const children: HtmlInlineNode[] = [];

  parent.contents().each((_, node) => {
    const nodeSelection = cheerio(node);

    if (node.type === 'text') {
      appendText(children, nodeSelection.text());
      return;
    }

    if (node.type === 'tag' && node.name === 'a') {
      children.push({
        type: 'link',
        href: sanitizeUrl(nodeSelection.attr('href') ?? ''),
        children: parseInlineChildren(cheerio, nodeSelection),
      });
      return;
    }

    appendInlineNodes(children, parseInlineChildren(cheerio, nodeSelection));
  });

  return children;
}

function appendInlineNodes(target: HtmlInlineNode[], nodes: HtmlInlineNode[]): void {
  for (const node of nodes) {
    if (node.type === 'text') {
      appendText(target, node.text);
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
  if (previous?.type === 'text') {
    previous.text += text;
    return;
  }

  nodes.push({ type: 'text', text });
}

function trimInlineEdges(nodes: HtmlInlineNode[]): void {
  const first = nodes[0];
  if (first?.type === 'text') {
    first.text = first.text.trimStart();
    if (!first.text) {
      nodes.shift();
    }
  } else if (first?.type === 'link') {
    trimInlineEdges(first.children);
  }

  const last = nodes[nodes.length - 1];
  if (last?.type === 'text') {
    last.text = last.text.trimEnd();
    if (!last.text) {
      nodes.pop();
    }
  } else if (last?.type === 'link') {
    trimInlineEdges(last.children);
  }
}

function sanitizeUrl(urlString: string): string {
  const url = urlString.trim();
  if (!url) {
    return '';
  }

  if (/[\u0000-\u001f\u007f\\]/.test(url)) {
    return 'unsafe:';
  }

  if (url.startsWith('/') && !url.startsWith('//')) {
    return url;
  }

  if (url.startsWith('./')) {
    return url;
  }

  try {
    const parsedUrl = new URL(url);
    if (
      (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:') &&
      parsedUrl.hostname &&
      !parsedUrl.username &&
      !parsedUrl.password
    ) {
      return parsedUrl.href;
    }
  } catch {
    return 'unsafe:';
  }

  return 'unsafe:';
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
