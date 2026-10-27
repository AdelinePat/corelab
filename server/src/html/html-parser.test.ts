import { describe, expect, it } from 'vitest';
import { parseHtml } from './html-parser';

// These tests cover the initial parser scope: text blocks and their order.
describe('parseHtml', () => {
  // Empty input should not produce any lesson content blocks.
  it('returns an empty document for empty input', () => {
    expect(parseHtml('')).toEqual([]);
  });

  it('parses paragraphs as text blocks', () => {
    expect(parseHtml('<p> A lesson paragraph. </p>')).toEqual([
      {
        type: 'paragraph',
        children: [{ type: 'text', text: 'A lesson paragraph.' }],
      },
    ]);
  });

  it('parses headings and paragraphs in document order', () => {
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

  it('extracts text nested in inline markup', () => {
    expect(parseHtml('<p>Read <strong>this carefully</strong>.</p>')).toEqual([
      {
        type: 'paragraph',
        children: [{ type: 'text', text: 'Read this carefully.' }],
      },
    ]);
  });
});