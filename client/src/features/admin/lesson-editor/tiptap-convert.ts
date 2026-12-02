import type { InlineNode, LessonBlock, TableCell } from '@/types/lesson-content'

// The JSON of a TipTap document (same shape as TipTap's JSONContent, written here
// so that the conversion can be tested without an editor).
export type DocMark = { type: string; attrs?: Record<string, unknown> }
export type DocNode = {
  type: string
  attrs?: Record<string, unknown>
  content?: DocNode[]
  text?: string
  marks?: DocMark[]
}

// the node that keeps, untouched, a block the editor cannot edit
// (video, embedded page, a list or table the editor cannot hold)
export const PRESERVED_BLOCK = 'preservedBlock'

// ---------------------------------------------------------------------------
// Our blocks → TipTap document (when the editor opens)
// ---------------------------------------------------------------------------

export function blocksToDoc(blocks: LessonBlock[]): DocNode {
  const content = blocks.map(blockToNode)
  // an empty document still needs one paragraph to type in
  return { type: 'doc', content: content.length > 0 ? content : [{ type: 'paragraph' }] }
}

function withContent(nodes: DocNode[]): { content?: DocNode[] } {
  return nodes.length > 0 ? { content: nodes } : {}
}

function preserved(block: LessonBlock): DocNode {
  return { type: PRESERVED_BLOCK, attrs: { block } }
}

function blockToNode(block: LessonBlock): DocNode {
  switch (block.type) {
    case 'PARAGRAPH':
      return { type: 'paragraph', ...withContent(inlineToNodes(block.content.children)) }
    case 'HEADING':
      return {
        type: 'heading',
        attrs: { level: block.content.level },
        ...withContent(inlineToNodes(block.content.children)),
      }
    case 'CODE_BLOCK':
      return {
        type: 'codeBlock',
        attrs: { language: block.content.language },
        ...withContent(block.content.code ? [{ type: 'text', text: block.content.code }] : []),
      }
    case 'IMAGE':
      return { type: 'image', attrs: { src: block.content.src, alt: block.content.alt } }
    case 'LIST':
      return listToNode(block) ?? preserved(block)
    case 'TABLE':
      return tableToNode(block) ?? preserved(block)
    case 'VIDEO':
    case 'IFRAME':
      return preserved(block)
  }
}

type ListBlock = Extract<LessonBlock, { type: 'LIST' }>
type TableBlock = Extract<LessonBlock, { type: 'TABLE' }>

// a TipTap list item must start with a paragraph: otherwise the list is kept as it is
function listToNode(block: ListBlock): DocNode | null {
  const items = block.content.items
  if (items.some((item) => item.blocks[0]?.type !== 'PARAGRAPH')) return null

  return {
    type: block.content.isOrdered ? 'orderedList' : 'bulletList',
    content: items.map((item) => ({ type: 'listItem', content: item.blocks.map(blockToNode) })),
  }
}

function tableToNode(block: TableBlock): DocNode | null {
  const rows = block.content.rows
  if (rows.length === 0 || rows.some((row) => row.cells.length === 0)) return null

  return {
    type: 'table',
    attrs: { caption: block.content.caption }, // not editable, but kept
    content: rows.map((row) => ({ type: 'tableRow', content: row.cells.map(cellToNode) })),
  }
}

function cellToNode(cell: TableCell): DocNode {
  return {
    type: cell.isHeader ? 'tableHeader' : 'tableCell',
    attrs: { colspan: cell.colSpan, rowspan: cell.rowSpan, colwidth: null },
    // a TipTap cell needs one block at least
    content: cell.blocks.length > 0 ? cell.blocks.map(blockToNode) : [{ type: 'paragraph' }],
  }
}

function markOf(node: InlineNode): DocMark | null {
  switch (node.type) {
    case 'BOLD':
      return { type: 'bold' }
    case 'ITALIC':
      return { type: 'italic' }
    case 'CODE':
      return { type: 'code' }
    case 'UNDERLINE':
      return { type: 'underline' }
    case 'CROSSED':
      return { type: 'strike' }
    case 'COLOR':
      return { type: 'textStyle', attrs: { color: node.color } } // the Color extension keeps it on textStyle
    case 'HIGHLIGHT':
      return { type: 'highlight', attrs: { color: node.color } }
    case 'LINK':
      return { type: 'link', attrs: { href: node.href } }
    default:
      return null
  }
}

// our nested inline nodes → flat TipTap text nodes, each with its marks
export function inlineToNodes(nodes: InlineNode[], marks: DocMark[] = []): DocNode[] {
  return nodes.flatMap((node): DocNode[] => {
    if (node.type === 'TEXT') {
      if (node.text === '') return []
      return [{ type: 'text', text: node.text, ...(marks.length > 0 ? { marks } : {}) }]
    }
    if (node.type === 'LINE_BREAK') return [{ type: 'hardBreak' }]
    const mark = markOf(node)
    return mark ? inlineToNodes(node.children, [...marks, mark]) : []
  })
}

// ---------------------------------------------------------------------------
// TipTap document → our blocks (at each change, for the draft and "Publish")
// Empty paragraphs and headings are left out: the server refuses empty blocks.
// ---------------------------------------------------------------------------

export function docToBlocks(doc: DocNode): LessonBlock[] {
  return childBlocks(doc.content)
}

function childBlocks(nodes: DocNode[] | undefined): LessonBlock[] {
  return (nodes ?? []).map(nodeToBlock).filter((block): block is LessonBlock => block !== null)
}

const HEADING_LEVELS = [1, 2, 3, 4, 5, 6] as const
type HeadingLevel = (typeof HEADING_LEVELS)[number]

function headingLevel(value: unknown): HeadingLevel {
  return HEADING_LEVELS.find((level) => level === value) ?? 2
}

function numberAttr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : fallback
}

function nodeToBlock(node: DocNode): LessonBlock | null {
  switch (node.type) {
    case 'paragraph': {
      const children = nodesToInline(node.content ?? [])
      return isBlank(children) ? null : { type: 'PARAGRAPH', content: { children } }
    }
    case 'heading': {
      const children = nodesToInline(node.content ?? [])
      return isBlank(children)
        ? null
        : { type: 'HEADING', content: { level: headingLevel(node.attrs?.level), children } }
    }
    case 'codeBlock': {
      const code = (node.content ?? []).map((child) => child.text ?? '').join('')
      if (code.trim() === '') return null
      const language = typeof node.attrs?.language === 'string' && node.attrs.language.trim() !== ''
        ? node.attrs.language.trim()
        : null
      return { type: 'CODE_BLOCK', content: { language, code } }
    }
    case 'image': {
      const src = typeof node.attrs?.src === 'string' ? node.attrs.src.trim() : ''
      const alt = typeof node.attrs?.alt === 'string' ? node.attrs.alt : ''
      return src === '' ? null : { type: 'IMAGE', content: { src, alt } }
    }
    case 'bulletList':
    case 'orderedList': {
      const items = (node.content ?? [])
        .map((item) => ({ blocks: childBlocks(item.content) }))
        .filter((item) => item.blocks.length > 0)
      return items.length === 0 ? null : { type: 'LIST', content: { isOrdered: node.type === 'orderedList', items } }
    }
    case 'table':
      return tableToBlock(node)
    case PRESERVED_BLOCK: {
      const block = node.attrs?.block
      return block && typeof block === 'object' ? (block as LessonBlock) : null
    }
    default:
      return null // a node the lesson format does not have
  }
}

function tableToBlock(node: DocNode): LessonBlock | null {
  const rows = (node.content ?? [])
    .map((row) => ({
      cells: (row.content ?? []).map(
        (cell): TableCell => ({
          isHeader: cell.type === 'tableHeader',
          colSpan: numberAttr(cell.attrs?.colspan, 1),
          rowSpan: numberAttr(cell.attrs?.rowspan, 1),
          blocks: childBlocks(cell.content), // an empty cell is allowed
        }),
      ),
    }))
    .filter((row) => row.cells.length > 0)
  if (rows.length === 0) return null

  const caption = Array.isArray(node.attrs?.caption) ? (node.attrs.caption as InlineNode[]) : null
  return { type: 'TABLE', content: { caption, rows } }
}

// outermost first: <link><highlight><color><bold><italic><underline><strike><code>text
const MARK_ORDER = ['link', 'highlight', 'textStyle', 'bold', 'italic', 'underline', 'strike', 'code']

// the yellow of a highlight that gives no color of its own
export const DEFAULT_HIGHLIGHT_COLOR = '#fef08a'

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i
const RGB = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*[\d.]+\s*)?\)$/i

// the server only stores "#rrggbb": "#F00" and "rgb(255, 0, 0)" (what the browser gives
// for a pasted color) both become "#ff0000"; anything else is null (the color is dropped)
export function normalizeColor(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const color = value.trim().toLowerCase()
  if (HEX.test(color)) {
    const digits = color.slice(1)
    return digits.length === 3 ? `#${[...digits].map((digit) => digit + digit).join('')}` : color
  }
  const rgb = RGB.exec(color)
  if (!rgb) return null
  const channels = rgb.slice(1, 4).map(Number)
  if (channels.some((channel) => channel > 255)) return null
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

function wrap(mark: DocMark, children: InlineNode[]): InlineNode {
  switch (mark.type) {
    case 'link':
      return { type: 'LINK', href: String(mark.attrs?.href ?? ''), children }
    case 'highlight':
      return { type: 'HIGHLIGHT', color: normalizeColor(mark.attrs?.color) ?? DEFAULT_HIGHLIGHT_COLOR, children }
    case 'textStyle':
      return { type: 'COLOR', color: normalizeColor(mark.attrs?.color) ?? '#000000', children }
    case 'bold':
      return { type: 'BOLD', children }
    case 'italic':
      return { type: 'ITALIC', children }
    case 'underline':
      return { type: 'UNDERLINE', children }
    case 'strike':
      return { type: 'CROSSED', children }
    default:
      return { type: 'CODE', children }
  }
}

// a mark the lesson can store: a known type, and a textStyle only when it carries a readable color
function isKept(mark: DocMark): boolean {
  if (!MARK_ORDER.includes(mark.type)) return false
  return mark.type !== 'textStyle' || normalizeColor(mark.attrs?.color) !== null
}

// one TipTap text node → our nested nodes (marks we do not know are dropped)
function textToInline(node: DocNode): InlineNode {
  const marks = (node.marks ?? [])
    .filter(isKept)
    .sort((a, b) => MARK_ORDER.indexOf(b.type) - MARK_ORDER.indexOf(a.type)) // innermost first
  return marks.reduce<InlineNode>((inner, mark) => wrap(mark, [inner]), { type: 'TEXT', text: node.text ?? '' })
}

function sameWrapper(a: InlineNode, b: InlineNode): boolean {
  if (a.type !== b.type || a.type === 'TEXT' || a.type === 'LINE_BREAK') return false
  if (a.type === 'LINK') return b.type === 'LINK' && a.href === b.href
  if (a.type === 'COLOR' || a.type === 'HIGHLIGHT') return 'color' in b && a.color === b.color
  return true
}

// adds a node at the end of a list, merging it with the last one when they are
// the same formatting: "**a** **b**" written in two text nodes becomes one BOLD node
function append(list: InlineNode[], node: InlineNode): InlineNode[] {
  const last = list[list.length - 1]
  if (last?.type === 'TEXT' && node.type === 'TEXT') {
    return [...list.slice(0, -1), { type: 'TEXT', text: last.text + node.text }]
  }
  if (last && sameWrapper(last, node) && 'children' in last && 'children' in node) {
    return [...list.slice(0, -1), { ...last, children: node.children.reduce(append, last.children) }]
  }
  return [...list, node]
}

export function nodesToInline(nodes: DocNode[]): InlineNode[] {
  return nodes
    .map((node): InlineNode | null => {
      if (node.type === 'text') return textToInline(node)
      if (node.type === 'hardBreak') return { type: 'LINE_BREAK' }
      return null
    })
    .filter((node): node is InlineNode => node !== null)
    .reduce<InlineNode[]>(append, [])
}

// nothing but spaces and line breaks
function isBlank(nodes: InlineNode[]): boolean {
  return nodes.every((node) => {
    if (node.type === 'TEXT') return node.text.trim() === ''
    if (node.type === 'LINE_BREAK') return true
    return isBlank(node.children)
  })
}

// what the grey box of a preserved block says
export function preservedLabel(block: unknown): string {
  const lessonBlock = block as LessonBlock | null
  switch (lessonBlock?.type) {
    case 'VIDEO':
      return `Video: ${lessonBlock.content.sources[0]?.src ?? ''}`
    case 'IFRAME':
      return `Embedded page: ${lessonBlock.content.src}`
    case 'LIST':
      return 'List kept as imported (it cannot be edited here)'
    case 'TABLE':
      return 'Table kept as imported (it cannot be edited here)'
    default:
      return 'Block kept as imported'
  }
}
