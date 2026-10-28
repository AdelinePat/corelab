import { describe, expect, it } from 'vitest';
import { parseHtml } from './html-parser';

// These tests cover text blocks, media blocks, and their document order.
describe('parseHtml', () => {
  // Empty input should not produce any lesson content blocks.
  it('should return an empty document when the input is empty', () => {
    expect(parseHtml('')).toEqual([]);
  });

  it('should parse paragraphs as text blocks when paragraph tags are present', () => {
    expect(parseHtml('<p> A lesson paragraph. </p>')).toEqual([
      {
        type: 'paragraph',
        children: [{ type: 'text', text: 'A lesson paragraph.' }],
      },
    ]);
  });

  it('should preserve heading and paragraph order when text block tags are mixed', () => {
    expect(parseHtml('<h1>Introduction</h1><p>First section.</p><h3>Details</h3>')).toEqual([
      {
        type: 'heading',
        level: 1,
        children: [{ type: 'text', text: 'Introduction' }],
      },
      {
        type: 'paragraph',
        children: [{ type: 'text', text: 'First section.' }],
      },
      {
        type: 'heading',
        level: 3,
        children: [{ type: 'text', text: 'Details' }],
      },
    ]);
  });

  it('should extract nested text when inline markup is present in a paragraph', () => {
    expect(parseHtml('<p>Read <strong>this carefully</strong>.</p>')).toEqual([
      {
        type: 'paragraph',
        children: [{ type: 'text', text: 'Read this carefully.' }],
      },
    ]);
  });

  it('should extract image nodes when img tags are present in html', () => {
    expect(parseHtml('<img src="/images/lesson.png" alt="Lesson diagram"><img src="/images/other.png">')).toEqual([
      { type: 'image', src: '/images/lesson.png', alt: 'Lesson diagram' },
      { type: 'image', src: '/images/other.png', alt: '' },
    ]);
  });

  it('should extract video nodes when video or iframe tags are present in html', () => {
    expect(parseHtml('<video src="/videos/lesson.mp4"></video><iframe src="https://video.example/embed/1"></iframe>')).toEqual([
      { type: 'video', src: '/videos/lesson.mp4' },
      { type: 'video', src: 'https://video.example/embed/1' },
    ]);
  });

  it('should preserve block order when text and media tags are mixed', () => {
    expect(parseHtml('<h1>Lesson</h1><img src="/lesson.png"><p>Details</p><video src="/lesson.mp4"></video>')).toEqual([
      {
        type: 'heading',
        level: 1,
        children: [{ type: 'text', text: 'Lesson' }],
      },
      { type: 'image', src: '/lesson.png', alt: '' },
      {
        type: 'paragraph',
        children: [{ type: 'text', text: 'Details' }],
      },
      { type: 'video', src: '/lesson.mp4' },
    ]);
  });

  it('should extract inline link nodes inside paragraphs', () => {
    expect(parseHtml('<p>Read <a href="https://example.com/guide"><strong>the guide</strong></a> now.</p>')).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Read ' },
          {
            type: 'link',
            href: 'https://example.com/guide',
            children: [{ type: 'text', text: 'the guide' }],
          },
          { type: 'text', text: ' now.' },
        ],
      },
    ]);
  });

  it('should sanitize unsafe javascript links in paragraph content', () => {
    expect(parseHtml('<p><a href="javascript:alert(1)">unsafe link</a></p>')).toEqual([
      {
        type: 'paragraph',
        children: [
          {
            type: 'link',
            href: 'unsafe:',
            children: [{ type: 'text', text: 'unsafe link' }],
          },
        ],
      },
    ]);
  });

  it('should allow valid http and https urls for images and links', () => {
    expect(parseHtml('<p><a href="http://example.com">HTTP</a> <a href="https://example.com">HTTPS</a></p><img src="http://example.com/image.png"><img src="https://example.com/image.png">')).toEqual([
      {
        type: 'paragraph',
        children: [
          {
            type: 'link',
            href: 'http://example.com/',
            children: [{ type: 'text', text: 'HTTP' }],
          },
          { type: 'text', text: ' ' },
          {
            type: 'link',
            href: 'https://example.com/',
            children: [{ type: 'text', text: 'HTTPS' }],
          },
        ],
      },
      { type: 'image', src: 'http://example.com/image.png', alt: '' },
      { type: 'image', src: 'https://example.com/image.png', alt: '' },
    ]);
  });

  it('should allow root-relative and dot-relative URLs when media and links use local paths', () => {
    expect(parseHtml('<p><a href="/lessons/1">Root path</a> <a href="./guide">Relative path</a></p><img src="/images/lesson.png"><video src="./lesson.mp4"></video>')).toEqual([
      {
        type: 'paragraph',
        children: [
          {
            type: 'link',
            href: '/lessons/1',
            children: [{ type: 'text', text: 'Root path' }],
          },
          { type: 'text', text: ' ' },
          {
            type: 'link',
            href: './guide',
            children: [{ type: 'text', text: 'Relative path' }],
          },
        ],
      },
      { type: 'image', src: '/images/lesson.png', alt: '' },
      { type: 'video', src: './lesson.mp4' },
    ]);
  });

  it('should replace unsafe URL protocols when links and media tags use them', () => {
    expect(parseHtml('<p><a href="data:text/html,unsafe">unsafe link</a></p><img src="javascript:alert(1)"><iframe src="file:///etc/passwd"></iframe><video src="vbscript:alert(1)"></video>')).toEqual([
      {
        type: 'paragraph',
        children: [
          {
            type: 'link',
            href: 'unsafe:',
            children: [{ type: 'text', text: 'unsafe link' }],
          },
        ],
      },
      { type: 'image', src: 'unsafe:', alt: '' },
      { type: 'video', src: 'unsafe:' },
      { type: 'video', src: 'unsafe:' },
    ]);
  });

  it('should reject protocol-relative URLs when attributes use an external authority', () => {
    expect(parseHtml('<p><a href="//example.com/page">external link</a></p><img src="//example.com/image.png">')).toEqual([
      {
        type: 'paragraph',
        children: [
          {
            type: 'link',
            href: 'unsafe:',
            children: [{ type: 'text', text: 'external link' }],
          },
        ],
      },
      { type: 'image', src: 'unsafe:', alt: '' },
    ]);
  });
});