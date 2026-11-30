import { describe, it, expect } from 'vitest'
import type { LessonBlock } from '@/types/lesson-content'
import {
  addTableColumn,
  addTableRow,
  fromEditable,
  moveBlock,
  newBlock,
  removeTableColumn,
  removeTableRow,
  toEditable,
  toLessonBlocks,
  updateBlock,
  type EditableBlock,
} from './block-editing'

const text = (value: string) => [{ type: 'TEXT' as const, text: value }]
const paragraph = (value: string): LessonBlock => ({ type: 'PARAGRAPH', content: { children: text(value) } })

describe('toEditable then fromEditable: an untouched block comes back the same', () => {
  const blocks: [string, LessonBlock][] = [
    ['paragraph', paragraph('Hello')],
    ['heading', { type: 'HEADING', content: { level: 3, children: text('Title') } }],
    [
      'list',
      { type: 'LIST', content: { isOrdered: true, items: [{ blocks: [paragraph('one')] }, { blocks: [paragraph('two')] }] } },
    ],
    ['code', { type: 'CODE_BLOCK', content: { language: 'php', code: '<?php echo 1;' } }],
    ['code without language', { type: 'CODE_BLOCK', content: { language: null, code: 'x' } }],
    ['image', { type: 'IMAGE', content: { src: 'https://a.b/c.png', alt: 'A cat' } }],
    ['video', { type: 'VIDEO', content: { sources: [{ src: 'https://a.b/v.mp4', mimeType: null }] } }],
    ['iframe', { type: 'IFRAME', content: { src: 'https://a.b/embed' } }],
    [
      'table',
      {
        type: 'TABLE',
        content: {
          caption: text('Prices'),
          rows: [
            { cells: [{ isHeader: true, colSpan: 1, rowSpan: 1, blocks: [paragraph('Name')] }] },
            { cells: [{ isHeader: false, colSpan: 1, rowSpan: 1, blocks: [paragraph('PHP')] }] },
          ],
        },
      },
    ],
  ]

  it.each(blocks)('should keep a %s', (_name, block) => {
    expect(fromEditable(toEditable(block))).toEqual(block)
  })
})

describe('toEditable: blocks the editor cannot change field by field stay as they are', () => {
  const kept: [string, LessonBlock][] = [
    [
      'a nested list',
      {
        type: 'LIST',
        content: {
          isOrdered: false,
          items: [{ blocks: [paragraph('a'), { type: 'LIST', content: { isOrdered: false, items: [{ blocks: [paragraph('b')] }] } }] }],
        },
      },
    ],
    [
      'a table with merged cells',
      { type: 'TABLE', content: { caption: null, rows: [{ cells: [{ isHeader: false, colSpan: 2, rowSpan: 1, blocks: [] }] }] } },
    ],
    [
      'a video with several sources',
      {
        type: 'VIDEO',
        content: {
          sources: [
            { src: 'https://a.b/v.webm', mimeType: 'video/webm' },
            { src: 'https://a.b/v.mp4', mimeType: 'video/mp4' },
          ],
        },
      },
    ],
  ]

  it.each(kept)('should keep %s as a raw block, sent back unchanged', (_name, block) => {
    const editable = toEditable(block)
    expect(editable.kind).toBe('raw')
    expect(fromEditable(editable)).toBe(block)
  })
})

describe('fromEditable', () => {
  it('should read the markup of a paragraph', () => {
    expect(fromEditable({ key: 1, kind: 'paragraph', text: 'PHP is **fast**' })).toEqual({
      type: 'PARAGRAPH',
      content: { children: [{ type: 'TEXT', text: 'PHP is ' }, { type: 'BOLD', children: text('fast') }] },
    })
  })

  it('should make one list item per non-empty line', () => {
    const block = fromEditable({ key: 1, kind: 'list', isOrdered: false, text: 'one\n\n  \ntwo' })
    expect(block).toEqual({
      type: 'LIST',
      content: { isOrdered: false, items: [{ blocks: [paragraph('one')] }, { blocks: [paragraph('two')] }] },
    })
  })

  it.each<[string, EditableBlock]>([
    ['paragraph', { key: 1, kind: 'paragraph', text: '   ' }],
    ['heading', { key: 1, kind: 'heading', level: 2, text: '' }],
    ['list', { key: 1, kind: 'list', isOrdered: true, text: '\n \n' }],
    ['code', { key: 1, kind: 'code', language: 'php', code: '  ' }],
    ['image', { key: 1, kind: 'image', src: ' ', alt: 'x' }],
  ])('should drop an empty %s (the server refuses empty blocks)', (_name, block) => {
    expect(fromEditable(block)).toBeNull()
  })

  it('should send an empty table cell as a cell without blocks', () => {
    const block = fromEditable({ key: 1, kind: 'table', caption: '', rows: [[{ isHeader: false, text: '' }]] })
    expect(block).toEqual({
      type: 'TABLE',
      content: { caption: null, rows: [{ cells: [{ isHeader: false, colSpan: 1, rowSpan: 1, blocks: [] }] }] },
    })
  })

  it('should trim the addresses of images', () => {
    expect(fromEditable({ key: 1, kind: 'image', src: ' https://a.b/c.png ', alt: '' })).toEqual({
      type: 'IMAGE',
      content: { src: 'https://a.b/c.png', alt: '' },
    })
  })
})

describe('toLessonBlocks', () => {
  it('should keep the order and leave out the empty blocks', () => {
    const blocks: EditableBlock[] = [
      { key: 1, kind: 'paragraph', text: 'first' },
      { key: 2, kind: 'paragraph', text: '' },
      { key: 3, kind: 'paragraph', text: 'last' },
    ]
    expect(toLessonBlocks(blocks)).toEqual([paragraph('first'), paragraph('last')])
  })
})

describe('newBlock', () => {
  it('should give every new block its own key', () => {
    expect(newBlock('paragraph').key).not.toBe(newBlock('paragraph').key)
  })

  it('should start a table with a header row and a normal row', () => {
    const table = newBlock('table')
    expect(table.kind === 'table' && table.rows.map((row) => row.map((cell) => cell.isHeader))).toEqual([
      [true, true],
      [false, false],
    ])
  })
})

describe('moveBlock', () => {
  it('should move a block up and down', () => {
    expect(moveBlock(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c'])
    expect(moveBlock(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b'])
  })

  it('should not move the first block up or the last block down', () => {
    expect(moveBlock(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
    expect(moveBlock(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  })
})

describe('updateBlock', () => {
  it('should replace only the block with the same key', () => {
    const first: EditableBlock = { key: 1, kind: 'paragraph', text: 'a' }
    const second: EditableBlock = { key: 2, kind: 'paragraph', text: 'b' }
    const result = updateBlock([first, second], { key: 2, kind: 'paragraph', text: 'B' })
    expect(result[0]).toBe(first)
    expect(result[1]).toEqual({ key: 2, kind: 'paragraph', text: 'B' })
  })
})

describe('table rows and columns', () => {
  const table = newBlock('table') as Extract<EditableBlock, { kind: 'table' }>

  it('should add a normal row as wide as the last row', () => {
    expect(addTableRow(table).rows[2]).toEqual([
      { isHeader: false, text: '' },
      { isHeader: false, text: '' },
    ])
  })

  it('should add a column: a header cell in the header row, a normal cell elsewhere', () => {
    const wider = addTableColumn(table)
    expect(wider.rows.map((row) => row.map((cell) => cell.isHeader))).toEqual([
      [true, true, true],
      [false, false, false],
    ])
  })

  it('should remove the last row and the last column, but always keep one', () => {
    expect(removeTableRow(table).rows).toHaveLength(1)
    expect(removeTableRow(removeTableRow(table)).rows).toHaveLength(1)
    expect(removeTableColumn(table).rows[0]).toHaveLength(1)
    expect(removeTableColumn(removeTableColumn(table)).rows[0]).toHaveLength(1)
  })
})
