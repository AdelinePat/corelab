import { describe, it, expect } from 'vitest'
import type { InlineNode } from '@/types/lesson-content'
import { inlineToText, plainText, textToInline } from './inline-markup'

describe('textToInline', () => {
  it('should keep plain text as one text node', () => {
    expect(textToInline('PHP is a language')).toEqual([{ type: 'TEXT', text: 'PHP is a language' }])
  })

  it('should read bold, italic and code', () => {
    expect(textToInline('a **b** *c* `d`')).toEqual([
      { type: 'TEXT', text: 'a ' },
      { type: 'BOLD', children: [{ type: 'TEXT', text: 'b' }] },
      { type: 'TEXT', text: ' ' },
      { type: 'ITALIC', children: [{ type: 'TEXT', text: 'c' }] },
      { type: 'TEXT', text: ' ' },
      { type: 'CODE', children: [{ type: 'TEXT', text: 'd' }] },
    ])
  })

  it('should read a link with a formatted text', () => {
    expect(textToInline('see [the **docs**](https://php.net)')).toEqual([
      { type: 'TEXT', text: 'see ' },
      {
        type: 'LINK',
        href: 'https://php.net',
        children: [
          { type: 'TEXT', text: 'the ' },
          { type: 'BOLD', children: [{ type: 'TEXT', text: 'docs' }] },
        ],
      },
    ])
  })

  it('should turn a new line into a line break', () => {
    expect(textToInline('one\ntwo')).toEqual([
      { type: 'TEXT', text: 'one' },
      { type: 'LINE_BREAK' },
      { type: 'TEXT', text: 'two' },
    ])
  })

  it('should not format inside code', () => {
    expect(textToInline('`**not bold**`')).toEqual([{ type: 'CODE', children: [{ type: 'TEXT', text: '**not bold**' }] }])
  })

  it('should keep a marker that is never closed as normal text', () => {
    expect(textToInline('2 * 3 and **oops')).toEqual([{ type: 'TEXT', text: '2 * 3 and **oops' }])
    expect(textToInline('[not a link] and `open')).toEqual([{ type: 'TEXT', text: '[not a link] and `open' }])
  })

  it('should keep a character written with a backslash as is', () => {
    expect(textToInline('\\*not italic\\*')).toEqual([{ type: 'TEXT', text: '*not italic*' }])
  })
})

describe('inlineToText', () => {
  it('should write the markup back', () => {
    const nodes: InlineNode[] = [
      { type: 'BOLD', children: [{ type: 'TEXT', text: 'PHP' }] },
      { type: 'TEXT', text: ' runs on the ' },
      { type: 'LINK', href: 'https://php.net', children: [{ type: 'TEXT', text: 'server' }] },
      { type: 'LINE_BREAK' },
      { type: 'CODE', children: [{ type: 'TEXT', text: 'echo' }] },
    ]
    expect(inlineToText(nodes)).toBe('**PHP** runs on the [server](https://php.net)\n`echo`')
  })

  it('should put a backslash before the special characters of a text', () => {
    expect(inlineToText([{ type: 'TEXT', text: '2*3 [x]' }])).toBe('2\\*3 \\[x\\]')
  })
})

describe('round trip: what the admin does not touch comes back the same', () => {
  const cases: [string, InlineNode[]][] = [
    ['plain text', [{ type: 'TEXT', text: 'Hello' }]],
    ['special characters', [{ type: 'TEXT', text: 'a * b ` c [d] \\ e' }]],
    [
      'bold inside italic',
      [{ type: 'ITALIC', children: [{ type: 'TEXT', text: 'a ' }, { type: 'BOLD', children: [{ type: 'TEXT', text: 'b' }] }] }],
    ],
    ['code with a backquote', [{ type: 'CODE', children: [{ type: 'TEXT', text: 'a`b' }] }]],
    [
      'link, line break and italic',
      [
        { type: 'LINK', href: 'https://a.b/c?d=1', children: [{ type: 'TEXT', text: 'go' }] },
        { type: 'LINE_BREAK' },
        { type: 'ITALIC', children: [{ type: 'TEXT', text: 'end' }] },
      ],
    ],
  ]

  it.each(cases)('should keep %s', (_name, nodes) => {
    expect(textToInline(inlineToText(nodes))).toEqual(nodes)
  })
})

describe('plainText', () => {
  it('should keep only the text', () => {
    expect(plainText(textToInline('**a** [b](https://x.y)\nc'))).toBe('a b\nc')
  })
})
