import type { InlineNode } from '@/types/lesson-content'

// The text of a paragraph, a heading, a list item or a table cell is edited as plain text
// with a small markup, then turned back into the inline nodes the server stores:
//   **bold**   *italic*   `code`   [text](https://link)   new line = line break
// A character can be written as is with a backslash before it: \*  \`  \[  \]  \\

const SPECIAL = /[\\*`[\]]/g

// inline nodes → text for the editor
export function inlineToText(nodes: InlineNode[]): string {
  return nodes.map(nodeToText).join('')
}

function nodeToText(node: InlineNode): string {
  switch (node.type) {
    case 'TEXT':
      return node.text.replace(SPECIAL, (char) => `\\${char}`)
    case 'LINE_BREAK':
      return '\n'
    case 'BOLD':
      return `**${inlineToText(node.children)}**`
    case 'ITALIC':
      return `*${inlineToText(node.children)}*`
    case 'CODE':
      // inside `code` nothing is formatted: only the backquote needs a backslash
      return `\`${plainText(node.children).replace(/[\\`]/g, (char) => `\\${char}`)}\``
    case 'LINK':
      return `[${inlineToText(node.children)}](${node.href})`
  }
}

// the text alone, without any formatting
export function plainText(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'TEXT') return node.text
      if (node.type === 'LINE_BREAK') return '\n'
      return plainText(node.children)
    })
    .join('')
}

// text from the editor → inline nodes.
// A marker that is never closed stays as normal text (no error for the admin).
// Like Markdown, * and ** only open before a non-space and only close after one:
// "2 * 3" stays text.
export function textToInline(text: string): InlineNode[] {
  return merge(parse(text, 0, null).nodes)
}

type Parsed = { nodes: InlineNode[]; end: number; closed: boolean }

// reads from "start" until the "stop" marker (or the end of the text when stop is null)
function parse(text: string, start: number, stop: string | null): Parsed {
  const nodes: InlineNode[] = []
  let i = start

  while (i < text.length) {
    // inside *italic*, "**" opens a bold part when that bold part is closed later
    // (*a **b*** = italic "a " + bold "b"); otherwise its first "*" closes the italic
    if (stop === '*' && text.startsWith('**', i) && opensAt(text, i + 2)) {
      const bold = parse(text, i + 2, '**')
      if (bold.closed) {
        nodes.push({ type: 'BOLD', children: merge(bold.nodes) })
        i = bold.end
        continue
      }
    }
    if (stop !== null && text.startsWith(stop, i) && (stop === ']' || closesAt(text, i, start))) {
      return { nodes, end: i + stop.length, closed: true }
    }
    const char = text[i]

    if (char === '\\' && i + 1 < text.length) {
      nodes.push({ type: 'TEXT', text: text[i + 1] })
      i += 2
      continue
    }
    if (char === '\n') {
      nodes.push({ type: 'LINE_BREAK' })
      i += 1
      continue
    }
    if (text.startsWith('**', i) && opensAt(text, i + 2)) {
      const inner = parse(text, i + 2, '**')
      if (inner.closed) {
        nodes.push({ type: 'BOLD', children: merge(inner.nodes) })
        i = inner.end
        continue
      }
    } else if (char === '*' && !text.startsWith('**', i) && opensAt(text, i + 1)) {
      const inner = parse(text, i + 1, '*')
      if (inner.closed) {
        nodes.push({ type: 'ITALIC', children: merge(inner.nodes) })
        i = inner.end
        continue
      }
    } else if (char === '`') {
      const code = readCode(text, i + 1)
      if (code) {
        nodes.push({ type: 'CODE', children: [{ type: 'TEXT', text: code.text }] })
        i = code.end
        continue
      }
    } else if (char === '[') {
      const link = readLink(text, i)
      if (link) {
        nodes.push(link.node)
        i = link.end
        continue
      }
    }

    // nothing special here (or a marker that is never closed): a normal character
    nodes.push({ type: 'TEXT', text: char })
    i += 1
  }
  return { nodes, end: i, closed: stop === null }
}

// a marker can open when the next character is a real character (not a space, not the end)
function opensAt(text: string, next: number): boolean {
  return next < text.length && !/\s/.test(text[next])
}

// a marker can close when the character before it is a real character
function closesAt(text: string, at: number, start: number): boolean {
  return at > start && !/\s/.test(text[at - 1])
}

// `code`: no formatting inside, only \` and \\ are special
function readCode(text: string, start: number): { text: string; end: number } | null {
  let value = ''
  let i = start
  while (i < text.length) {
    if (text[i] === '\\' && i + 1 < text.length) {
      value += text[i + 1]
      i += 2
    } else if (text[i] === '`') {
      return { text: value, end: i + 1 }
    } else {
      value += text[i]
      i += 1
    }
  }
  return null
}

// [text](url): the text can be formatted, the url is read as is until ")"
function readLink(text: string, start: number): { node: InlineNode; end: number } | null {
  const label = parse(text, start + 1, ']')
  if (!label.closed || text[label.end] !== '(') return null
  const close = text.indexOf(')', label.end + 1)
  if (close === -1) return null
  const href = text.slice(label.end + 1, close).trim()
  if (href === '') return null
  return { node: { type: 'LINK', href, children: merge(label.nodes) }, end: close + 1 }
}

// "a" + "b" + "c" → "abc": one TEXT node per run of normal text
function merge(nodes: InlineNode[]): InlineNode[] {
  const merged: InlineNode[] = []
  for (const node of nodes) {
    const last = merged[merged.length - 1]
    if (node.type === 'TEXT' && last?.type === 'TEXT') {
      merged[merged.length - 1] = { type: 'TEXT', text: last.text + node.text }
    } else {
      merged.push(node)
    }
  }
  return merged
}
