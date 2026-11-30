import type { InlineNode, LessonBlock } from '@/types/lesson-content'
import { inlineToText, textToInline } from './inline-markup'

// One block of the lesson, in a shape that is easy to edit with inputs.
// "raw" = a block the editor cannot change field by field (nested list, merged table cells,
// several video sources...): it is kept exactly as it is, it can only be moved or deleted.
export type EditableBlock = { key: number } & (
  | { kind: 'paragraph'; text: string }
  | { kind: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; text: string }
  | { kind: 'list'; isOrdered: boolean; text: string } // one item per line
  | { kind: 'code'; language: string; code: string }
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'video'; src: string }
  | { kind: 'iframe'; src: string }
  | { kind: 'table'; caption: string; rows: { isHeader: boolean; text: string }[][] }
  | { kind: 'raw'; block: LessonBlock }
)

export type BlockKind = EditableBlock['kind']

// a different key for every block on screen: React needs it to keep each input in place
let nextKey = 1
function key(): number {
  return nextKey++
}

// a lesson block → its editable form
export function toEditable(block: LessonBlock): EditableBlock {
  switch (block.type) {
    case 'PARAGRAPH':
      return { key: key(), kind: 'paragraph', text: inlineToText(block.content.children) }
    case 'HEADING':
      return { key: key(), kind: 'heading', level: block.content.level, text: inlineToText(block.content.children) }
    case 'CODE_BLOCK':
      return { key: key(), kind: 'code', language: block.content.language ?? '', code: block.content.code }
    case 'IMAGE':
      return { key: key(), kind: 'image', src: block.content.src, alt: block.content.alt }
    case 'IFRAME':
      return { key: key(), kind: 'iframe', src: block.content.src }
    case 'VIDEO':
      return block.content.sources.length === 1
        ? { key: key(), kind: 'video', src: block.content.sources[0].src }
        : { key: key(), kind: 'raw', block }
    case 'LIST': {
      const lines = block.content.items.map((item) => simpleText(item.blocks))
      return lines.every((line): line is string => line !== null && !line.includes('\n'))
        ? { key: key(), kind: 'list', isOrdered: block.content.isOrdered, text: lines.join('\n') }
        : { key: key(), kind: 'raw', block }
    }
    case 'TABLE': {
      const rows = block.content.rows.map((row) =>
        row.cells.map((cell) => {
          const text = cell.colSpan === 1 && cell.rowSpan === 1 ? simpleText(cell.blocks) : null
          return text === null ? null : { isHeader: cell.isHeader, text }
        }),
      )
      const simple = rows.every((row) => row.every((cell) => cell !== null))
      return simple
        ? {
            key: key(),
            kind: 'table',
            caption: block.content.caption ? inlineToText(block.content.caption) : '',
            rows: rows as { isHeader: boolean; text: string }[][],
          }
        : { key: key(), kind: 'raw', block }
    }
  }
}

// a list item or a table cell that is only text (one paragraph, or empty) → that text.
// Anything else (an image, a nested list...) → null: the block is kept as is.
function simpleText(blocks: LessonBlock[]): string | null {
  if (blocks.length === 0) return ''
  if (blocks.length === 1 && blocks[0].type === 'PARAGRAPH') return inlineToText(blocks[0].content.children)
  return null
}

// the editable form → the lesson block sent to the server.
// null = the block is empty: it is not sent (the server refuses empty blocks).
export function fromEditable(block: EditableBlock): LessonBlock | null {
  switch (block.kind) {
    case 'paragraph': {
      const children = inline(block.text)
      return children ? { type: 'PARAGRAPH', content: { children } } : null
    }
    case 'heading': {
      const children = inline(block.text)
      return children ? { type: 'HEADING', content: { level: block.level, children } } : null
    }
    case 'list': {
      const items = block.text
        .split('\n')
        .map((line) => inline(line))
        .filter((children): children is InlineNode[] => children !== null)
        .map((children) => ({ blocks: [{ type: 'PARAGRAPH' as const, content: { children } }] }))
      return items.length > 0 ? { type: 'LIST', content: { isOrdered: block.isOrdered, items } } : null
    }
    case 'code':
      return block.code.trim() === ''
        ? null
        : { type: 'CODE_BLOCK', content: { language: block.language.trim() || null, code: block.code } }
    case 'image':
      return block.src.trim() === '' ? null : { type: 'IMAGE', content: { src: block.src.trim(), alt: block.alt.trim() } }
    case 'video':
      return block.src.trim() === ''
        ? null
        : { type: 'VIDEO', content: { sources: [{ src: block.src.trim(), mimeType: null }] } }
    case 'iframe':
      return block.src.trim() === '' ? null : { type: 'IFRAME', content: { src: block.src.trim() } }
    case 'table': {
      const rows = block.rows
        .filter((row) => row.length > 0)
        .map((row) => ({
          cells: row.map((cell) => {
            const children = inline(cell.text)
            return {
              isHeader: cell.isHeader,
              colSpan: 1,
              rowSpan: 1,
              blocks: children ? [{ type: 'PARAGRAPH' as const, content: { children } }] : [], // empty cell: allowed
            }
          }),
        }))
      if (rows.length === 0) return null
      return { type: 'TABLE', content: { caption: inline(block.caption), rows } }
    }
    case 'raw':
      return block.block
  }
}

// text → inline nodes, null when there is nothing but spaces
function inline(text: string): InlineNode[] | null {
  return text.trim() === '' ? null : textToInline(text.trim())
}

// every block of the editor → the "blocks" sent with PUT /api/lessons/:lessonId/content
export function toLessonBlocks(blocks: EditableBlock[]): LessonBlock[] {
  return blocks.map(fromEditable).filter((block): block is LessonBlock => block !== null)
}

// a new, empty block of the chosen kind (added at the end of the lesson)
export function newBlock(kind: Exclude<BlockKind, 'raw'>): EditableBlock {
  switch (kind) {
    case 'paragraph':
      return { key: key(), kind, text: '' }
    case 'heading':
      return { key: key(), kind, level: 2, text: '' }
    case 'list':
      return { key: key(), kind, isOrdered: false, text: '' }
    case 'code':
      return { key: key(), kind, language: '', code: '' }
    case 'image':
      return { key: key(), kind, src: '', alt: '' }
    case 'video':
    case 'iframe':
      return { key: key(), kind, src: '' }
    case 'table':
      return {
        key: key(),
        kind,
        caption: '',
        rows: [
          [
            { isHeader: true, text: '' },
            { isHeader: true, text: '' },
          ],
          [
            { isHeader: false, text: '' },
            { isHeader: false, text: '' },
          ],
        ],
      }
  }
}

// move one block up (-1) or down (+1). A NEW array; nothing moves past the ends
export function moveBlock<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction
  if (target < 0 || target >= items.length) return items
  const moved = [...items]
  ;[moved[index], moved[target]] = [moved[target], moved[index]]
  return moved
}

// replace the block that has this key (the other blocks stay the same objects)
export function updateBlock(blocks: EditableBlock[], changed: EditableBlock): EditableBlock[] {
  return blocks.map((block) => (block.key === changed.key ? changed : block))
}

type TableBlock = Extract<EditableBlock, { kind: 'table' }>

// table: a new empty row at the bottom, as wide as the last row
export function addTableRow(table: TableBlock): TableBlock {
  const width = Math.max(1, table.rows[table.rows.length - 1]?.length ?? 1)
  return { ...table, rows: [...table.rows, Array.from({ length: width }, () => ({ isHeader: false, text: '' }))] }
}

// table: remove the last row (one row always stays)
export function removeTableRow(table: TableBlock): TableBlock {
  return table.rows.length <= 1 ? table : { ...table, rows: table.rows.slice(0, -1) }
}

// table: a new empty cell at the end of every row (a header cell in a header row)
export function addTableColumn(table: TableBlock): TableBlock {
  return {
    ...table,
    rows: table.rows.map((row) => [...row, { isHeader: row.length > 0 && row.every((cell) => cell.isHeader), text: '' }]),
  }
}

// table: remove the last cell of every row (one column always stays)
export function removeTableColumn(table: TableBlock): TableBlock {
  return table.rows.every((row) => row.length <= 1) ? table : { ...table, rows: table.rows.map((row) => (row.length > 1 ? row.slice(0, -1) : row)) }
}
