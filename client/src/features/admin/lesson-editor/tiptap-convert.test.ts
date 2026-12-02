import { describe, it, expect } from 'vitest'
import type { InlineNode, LessonBlock } from '@/types/lesson-content'
import { blocksToDoc, docToBlocks, nodesToInline, normalizeColor, preservedLabel, PRESERVED_BLOCK } from './tiptap-convert'

const text = (value: string): InlineNode => ({ type: 'TEXT', text: value })
const paragraph = (...children: InlineNode[]): LessonBlock => ({ type: 'PARAGRAPH', content: { children } })

// what the editor must give back: exactly what it was opened with
function roundTrip(blocks: LessonBlock[]): LessonBlock[] {
  return docToBlocks(blocksToDoc(blocks))
}

describe('blocksToDoc / docToBlocks', () => {
  it('should give back the same paragraphs with every kind of formatting', () => {
    const blocks = [
      paragraph(
        text('Hello '),
        { type: 'BOLD', children: [text('big '), { type: 'ITALIC', children: [text('world')] }] },
        { type: 'LINE_BREAK' },
        { type: 'LINK', href: 'https://example.com', children: [text('a link'), { type: 'CODE', children: [text('x')] }] },
      ),
    ]
    expect(roundTrip(blocks)).toEqual(blocks)
  })

  it('should give back headings, code, images, nested lists and tables', () => {
    const blocks: LessonBlock[] = [
      { type: 'HEADING', content: { level: 3, children: [text('Part 1')] } },
      { type: 'CODE_BLOCK', content: { language: 'php', code: '<?php echo 1;\n' } },
      { type: 'IMAGE', content: { src: 'https://example.com/a.png', alt: 'A diagram' } },
      {
        type: 'LIST',
        content: {
          isOrdered: true,
          items: [{ blocks: [paragraph(text('a')), { type: 'LIST', content: { isOrdered: false, items: [{ blocks: [paragraph(text('b'))] }] } }] }],
        },
      },
      {
        type: 'TABLE',
        content: {
          caption: [text('Prices')],
          rows: [
            { cells: [{ isHeader: true, colSpan: 1, rowSpan: 1, blocks: [paragraph(text('Name'))] }, { isHeader: true, colSpan: 2, rowSpan: 1, blocks: [] }] },
          ],
        },
      },
    ]
    expect(roundTrip(blocks)).toEqual(blocks)
  })

  it('should keep the blocks the editor cannot edit exactly as they were', () => {
    const blocks: LessonBlock[] = [
      { type: 'VIDEO', content: { sources: [{ src: 'https://example.com/v.mp4', mimeType: 'video/mp4' }] } },
      { type: 'IFRAME', content: { src: 'https://example.com/embed' } },
      // a list item that starts with an image: TipTap needs a paragraph first
      { type: 'LIST', content: { isOrdered: false, items: [{ blocks: [{ type: 'IMAGE', content: { src: 'https://e.com/i.png', alt: '' } }] }] } },
    ]
    const doc = blocksToDoc(blocks)

    expect(doc.content?.map((node) => node.type)).toEqual([PRESERVED_BLOCK, PRESERVED_BLOCK, PRESERVED_BLOCK])
    expect(docToBlocks(doc)).toEqual(blocks)
  })

  it('should open an empty lesson with one empty paragraph to type in', () => {
    expect(blocksToDoc([])).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
  })
})

describe('docToBlocks', () => {
  it('should leave out empty paragraphs, headings and code blocks', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: '   ' }, { type: 'hardBreak' }] },
        { type: 'heading', attrs: { level: 2 } },
        { type: 'codeBlock', attrs: { language: null }, content: [{ type: 'text', text: '  ' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'kept' }] },
      ],
    }
    expect(docToBlocks(doc)).toEqual([paragraph(text('kept'))])
  })

  it('should leave out empty list items, and a list with nothing in it', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph' }] },
          ],
        },
        { type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] },
      ],
    }
    expect(docToBlocks(doc)).toEqual([
      { type: 'LIST', content: { isOrdered: false, items: [{ blocks: [paragraph(text('one'))] }] } },
    ])
  })

  it('should turn an empty language into null and an image without address into nothing', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'codeBlock', attrs: { language: '' }, content: [{ type: 'text', text: 'x = 1' }] },
        { type: 'image', attrs: { src: '', alt: 'nothing' } },
      ],
    }
    expect(docToBlocks(doc)).toEqual([{ type: 'CODE_BLOCK', content: { language: null, code: 'x = 1' } }])
  })

  it('should drop nodes the lesson format does not have', () => {
    expect(docToBlocks({ type: 'doc', content: [{ type: 'blockquote', content: [] }] })).toEqual([])
  })
})

describe('nodesToInline', () => {
  it('should merge neighbours with the same formatting into one node', () => {
    const nodes = [
      { type: 'text', text: 'a', marks: [{ type: 'bold' }] },
      { type: 'text', text: 'b', marks: [{ type: 'italic' }, { type: 'bold' }] },
    ]
    expect(nodesToInline(nodes)).toEqual([
      { type: 'BOLD', children: [text('a'), { type: 'ITALIC', children: [text('b')] }] },
    ])
  })

  it('should keep two links to different addresses apart', () => {
    const nodes = [
      { type: 'text', text: 'one', marks: [{ type: 'link', attrs: { href: 'https://a.com' } }] },
      { type: 'text', text: 'two', marks: [{ type: 'link', attrs: { href: 'https://b.com' } }] },
    ]
    expect(nodesToInline(nodes)).toEqual([
      { type: 'LINK', href: 'https://a.com', children: [text('one')] },
      { type: 'LINK', href: 'https://b.com', children: [text('two')] },
    ])
  })

  it('should drop a mark the lesson format does not have, and keep its text', () => {
    expect(nodesToInline([{ type: 'text', text: 'small', marks: [{ type: 'subscript' }] }])).toEqual([text('small')])
  })
})

describe('preservedLabel', () => {
  it('should say what the grey box holds', () => {
    expect(preservedLabel({ type: 'VIDEO', content: { sources: [{ src: 'v.mp4', mimeType: null }] } })).toBe('Video: v.mp4')
    expect(preservedLabel({ type: 'IFRAME', content: { src: 'https://e.com' } })).toBe('Embedded page: https://e.com')
    expect(preservedLabel(null)).toBe('Block kept as imported')
  })
})

describe('underline, strikethrough and colors', () => {
  it('should give back the same paragraph with every new format', () => {
    const blocks = [
      paragraph(
        { type: 'UNDERLINE', children: [text('under')] },
        { type: 'CROSSED', children: [text('old')] },
        { type: 'COLOR', color: '#dc2626', children: [text('red')] },
        { type: 'HIGHLIGHT', color: '#fef08a', children: [{ type: 'BOLD', children: [text('note')] }] },
      ),
    ]
    expect(roundTrip(blocks)).toEqual(blocks)
  })

  it('should keep a color and a highlight on the same words', () => {
    const blocks = [
      paragraph({
        type: 'HIGHLIGHT',
        color: '#bfdbfe',
        children: [{ type: 'COLOR', color: '#2563eb', children: [{ type: 'UNDERLINE', children: [text('both')] }] }],
      }),
    ]
    expect(roundTrip(blocks)).toEqual(blocks)
  })

  it('should turn the TipTap marks into our nodes', () => {
    const nodes = [
      { type: 'text', text: 'a', marks: [{ type: 'underline' }, { type: 'strike' }] },
      { type: 'text', text: 'b', marks: [{ type: 'textStyle', attrs: { color: 'rgb(220, 38, 38)' } }] },
      { type: 'text', text: 'c', marks: [{ type: 'highlight', attrs: { color: null } }] },
    ]
    expect(nodesToInline(nodes)).toEqual([
      { type: 'UNDERLINE', children: [{ type: 'CROSSED', children: [text('a')] }] },
      { type: 'COLOR', color: '#dc2626', children: [text('b')] },
      { type: 'HIGHLIGHT', color: '#fef08a', children: [text('c')] },
    ])
  })

  it('should drop a text style without a readable color, and keep its text', () => {
    const nodes = [{ type: 'text', text: 'x', marks: [{ type: 'textStyle', attrs: { color: 'var(--brand)' } }] }]
    expect(nodesToInline(nodes)).toEqual([text('x')])
  })

  it('should keep apart two neighbours of different colors', () => {
    const nodes = [
      { type: 'text', text: 'a', marks: [{ type: 'textStyle', attrs: { color: '#dc2626' } }] },
      { type: 'text', text: 'b', marks: [{ type: 'textStyle', attrs: { color: '#2563eb' } }] },
    ]
    expect(nodesToInline(nodes)).toHaveLength(2)
  })
})

describe('normalizeColor', () => {
  it.each([
    ['#DC2626', '#dc2626'],
    ['#f00', '#ff0000'],
    ['rgb(220, 38, 38)', '#dc2626'],
  ])('should turn %s into %s', (input, expected) => {
    expect(normalizeColor(input)).toBe(expected)
  })

  it.each([[null], [''], ['red'], ['rgb(300, 0, 0)'], ['url(x)']])('should refuse %s', (input) => {
    expect(normalizeColor(input)).toBeNull()
  })
})
