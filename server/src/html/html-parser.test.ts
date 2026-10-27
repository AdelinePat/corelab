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
});