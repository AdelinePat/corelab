import { describe, expect, it } from 'vitest';
import { parseHtml } from './html-parser';
import { HtmlBlockType, HtmlInlineType } from './html-parser-types';

describe('parseHtml', () => {
  it('should return an empty document when the input is empty', () => {
    expect(parseHtml('')).toEqual([]);
  });

  it('should parse paragraphs when paragraph tags are present', () => {
    expect(parseHtml('<p> A lesson paragraph. </p>')).toEqual([
      {
        type: HtmlBlockType.PARAGRAPH,
        content: {
          children: [{ type: HtmlInlineType.TEXT, text: 'A lesson paragraph.' }],
        },
      },
    ]);
  });

  it('should preserve heading and paragraph order when text block tags are mixed', () => {
    expect(parseHtml('<h1>Introduction</h1><p>First section.</p><h3>Details</h3>')).toEqual([
      {
        type: HtmlBlockType.HEADING,
        content: {
          level: 1,
          children: [{ type: HtmlInlineType.TEXT, text: 'Introduction' }],
        },
      },
      {
        type: HtmlBlockType.PARAGRAPH,
        content: {
          children: [{ type: HtmlInlineType.TEXT, text: 'First section.' }],
        },
      },
      {
        type: HtmlBlockType.HEADING,
        content: {
          level: 3,
          children: [{ type: HtmlInlineType.TEXT, text: 'Details' }],
        },
      },
    ]);
  });

  it('should preserve inline formatting when formatting tags are present in a paragraph', () => {
    expect(
      parseHtml('<p><strong>Bold</strong> <b>also bold</b>, <em>italic</em> <i>also italic</i>, and <code>code</code>.</p>'),
    ).toEqual([
      {
        type: HtmlBlockType.PARAGRAPH,
        content: {
          children: [
            {
              type: HtmlInlineType.BOLD,
              children: [{ type: HtmlInlineType.TEXT, text: 'Bold' }],
            },
            { type: HtmlInlineType.TEXT, text: ' ' },
            {
              type: HtmlInlineType.BOLD,
              children: [{ type: HtmlInlineType.TEXT, text: 'also bold' }],
            },
            { type: HtmlInlineType.TEXT, text: ', ' },
            {
              type: HtmlInlineType.ITALIC,
              children: [{ type: HtmlInlineType.TEXT, text: 'italic' }],
            },
            { type: HtmlInlineType.TEXT, text: ' ' },
            {
              type: HtmlInlineType.ITALIC,
              children: [{ type: HtmlInlineType.TEXT, text: 'also italic' }],
            },
            { type: HtmlInlineType.TEXT, text: ', and ' },
            {
              type: HtmlInlineType.CODE,
              children: [{ type: HtmlInlineType.TEXT, text: 'code' }],
            },
            { type: HtmlInlineType.TEXT, text: '.' },
          ],
        },
      },
    ]);
  });

  it('should extract image nodes when img tags are present in html', () => {
    expect(
      parseHtml('<img src="/images/lesson.png" alt="Lesson diagram"><img src="/images/other.png">'),
    ).toEqual([
      {
        type: HtmlBlockType.IMAGE,
        content: { src: '/images/lesson.png', alt: 'Lesson diagram' },
      },
      {
        type: HtmlBlockType.IMAGE,
        content: { src: '/images/other.png', alt: '' },
      },
    ]);
  });

  it('should extract video nodes when video or iframe tags are present', () => {
    expect(
      parseHtml(
        '<video src="/videos/lesson.mp4"></video><iframe src="https://video.example/embed/1"></iframe>',
      ),
    ).toEqual([
      {
        type: HtmlBlockType.VIDEO,
        content: { src: '/videos/lesson.mp4' },
      },
      {
        type: HtmlBlockType.VIDEO,
        content: { src: 'https://video.example/embed/1' },
      },
    ]);
  });

  it('should preserve block order when text and media tags are mixed', () => {
    expect(
      parseHtml(
        '<h1>Lesson</h1><img src="/lesson.png"><p>Details</p><video src="/lesson.mp4"></video>',
      ),
    ).toEqual([
      {
        type: HtmlBlockType.HEADING,
        content: {
          level: 1,
          children: [{ type: HtmlInlineType.TEXT, text: 'Lesson' }],
        },
      },
      {
        type: HtmlBlockType.IMAGE,
        content: { src: '/lesson.png', alt: '' },
      },
      {
        type: HtmlBlockType.PARAGRAPH,
        content: {
          children: [{ type: HtmlInlineType.TEXT, text: 'Details' }],
        },
      },
      {
        type: HtmlBlockType.VIDEO,
        content: { src: '/lesson.mp4' },
      },
    ]);
  });

  it('should extract inline link nodes inside paragraphs', () => {
    expect(
      parseHtml(
        '<p>Read <a href="https://example.com/guide"><strong>the guide</strong></a> now.</p>',
      ),
    ).toEqual([
      {
        type: HtmlBlockType.PARAGRAPH,
        content: {
          children: [
            { type: HtmlInlineType.TEXT, text: 'Read ' },
            {
              type: HtmlInlineType.LINK,
              href: 'https://example.com/guide',
              children: [
                {
                  type: HtmlInlineType.BOLD,
                  children: [{ type: HtmlInlineType.TEXT, text: 'the guide' }],
                },
              ],
            },
            { type: HtmlInlineType.TEXT, text: ' now.' },
          ],
        },
      },
    ]);
  });

  it('should sanitize unsafe javascript links when links are present in paragraphs', () => {
    expect(parseHtml('<p><a href="javascript:alert(1)">unsafe link</a></p>')).toEqual([
      {
        type: HtmlBlockType.PARAGRAPH,
        content: {
          children: [
            {
              type: HtmlInlineType.LINK,
              href: 'unsafe:',
              children: [{ type: HtmlInlineType.TEXT, text: 'unsafe link' }],
            },
          ],
        },
      },
    ]);
  });

  it('should allow http and https URLs when links and images use absolute URLs', () => {
    expect(
      parseHtml(
        '<p><a href="http://example.com">HTTP</a> <a href="https://example.com">HTTPS</a></p><img src="http://example.com/image.png"><img src="https://example.com/image.png">',
      ),
    ).toEqual([
      {
        type: HtmlBlockType.PARAGRAPH,
        content: {
          children: [
            {
              type: HtmlInlineType.LINK,
              href: 'http://example.com/',
              children: [{ type: HtmlInlineType.TEXT, text: 'HTTP' }],
            },
            { type: HtmlInlineType.TEXT, text: ' ' },
            {
              type: HtmlInlineType.LINK,
              href: 'https://example.com/',
              children: [{ type: HtmlInlineType.TEXT, text: 'HTTPS' }],
            },
          ],
        },
      },
      {
        type: HtmlBlockType.IMAGE,
        content: { src: 'http://example.com/image.png', alt: '' },
      },
      {
        type: HtmlBlockType.IMAGE,
        content: { src: 'https://example.com/image.png', alt: '' },
      },
    ]);
  });

  it('should allow local paths when links and media use relative URLs', () => {
    expect(
      parseHtml(
        '<p><a href="/lessons/1">Root path</a> <a href="./guide">Relative path</a></p><img src="/images/lesson.png"><video src="./lesson.mp4"></video>',
      ),
    ).toEqual([
      {
        type: HtmlBlockType.PARAGRAPH,
        content: {
          children: [
            {
              type: HtmlInlineType.LINK,
              href: '/lessons/1',
              children: [{ type: HtmlInlineType.TEXT, text: 'Root path' }],
            },
            { type: HtmlInlineType.TEXT, text: ' ' },
            {
              type: HtmlInlineType.LINK,
              href: './guide',
              children: [{ type: HtmlInlineType.TEXT, text: 'Relative path' }],
            },
          ],
        },
      },
      {
        type: HtmlBlockType.IMAGE,
        content: { src: '/images/lesson.png', alt: '' },
      },
      {
        type: HtmlBlockType.VIDEO,
        content: { src: './lesson.mp4' },
      },
    ]);
  });

  it('should replace unsafe URLs when links and media use dangerous protocols', () => {
    expect(
      parseHtml(
        '<p><a href="data:text/html,unsafe">unsafe link</a></p><img src="javascript:alert(1)"><iframe src="file:///etc/passwd"></iframe><video src="vbscript:alert(1)"></video>',
      ),
    ).toEqual([
      {
        type: HtmlBlockType.PARAGRAPH,
        content: {
          children: [
            {
              type: HtmlInlineType.LINK,
              href: 'unsafe:',
              children: [{ type: HtmlInlineType.TEXT, text: 'unsafe link' }],
            },
          ],
        },
      },
      {
        type: HtmlBlockType.IMAGE,
        content: { src: 'unsafe:', alt: '' },
      },
      { type: HtmlBlockType.VIDEO, content: { src: 'unsafe:' } },
      { type: HtmlBlockType.VIDEO, content: { src: 'unsafe:' } },
    ]);
  });

  it('should reject protocol-relative URLs when links and images use external authorities', () => {
    expect(
      parseHtml(
        '<p><a href="//example.com/page">external link</a></p><img src="//example.com/image.png">',
      ),
    ).toEqual([
      {
        type: HtmlBlockType.PARAGRAPH,
        content: {
          children: [
            {
              type: HtmlInlineType.LINK,
              href: 'unsafe:',
              children: [{ type: HtmlInlineType.TEXT, text: 'external link' }],
            },
          ],
        },
      },
      {
        type: HtmlBlockType.IMAGE,
        content: { src: 'unsafe:', alt: '' },
      },
    ]);
  });

  it('should parse unordered and ordered lists when list tags are present', () => {
    expect(parseHtml('<ul><li>First</li><li>Second</li></ul><ol><li>Third</li></ol>')).toEqual([
      {
        type: HtmlBlockType.LIST,
        content: {
          items: [
            [{ type: HtmlInlineType.TEXT, text: 'First' }],
            [{ type: HtmlInlineType.TEXT, text: 'Second' }],
          ],
        },
      },
      {
        type: HtmlBlockType.LIST,
        content: {
          items: [[{ type: HtmlInlineType.TEXT, text: 'Third' }]],
        },
      },
    ]);
  });
});
