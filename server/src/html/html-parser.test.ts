import { describe, expect, it } from 'vitest';
import { parseHtml } from './html-parser';

describe('parseHtml', () => {
  // Empty input should not produce any lesson content blocks.
  it('returns an empty document for empty input', () => {
    expect(parseHtml('')).toEqual([]);
  });
});