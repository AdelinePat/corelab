import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { InlineNode, LessonBlock } from '@/types/lesson-content'
import { Blocks } from './LessonContent'

const text = (value: string): InlineNode => ({ type: 'TEXT', text: value })

function show(...children: InlineNode[]) {
  const blocks: LessonBlock[] = [{ type: 'PARAGRAPH', content: { children } }]
  render(<Blocks blocks={blocks} />)
}

describe('Blocks: underline, strikethrough and colors', () => {
  it('should underline and strike through', () => {
    show({ type: 'UNDERLINE', children: [text('under')] }, { type: 'CROSSED', children: [text('old')] })

    expect(screen.getByText('under').tagName).toBe('U')
    expect(screen.getByText('old').tagName).toBe('S')
  })

  it('should color the text', () => {
    show({ type: 'COLOR', color: '#dc2626', children: [text('red')] })

    expect(screen.getByText('red')).toHaveStyle({ color: '#dc2626' })
  })

  it('should highlight the text with its background color', () => {
    show({ type: 'HIGHLIGHT', color: '#fef08a', children: [text('note')] })

    const mark = screen.getByText('note')
    expect(mark.tagName).toBe('MARK')
    expect(mark).toHaveStyle({ backgroundColor: '#fef08a' })
  })

  it('should never put in a style a color that is not #rrggbb', () => {
    show({ type: 'COLOR', color: 'red; background: url(x)', children: [text('safe')] })

    expect(screen.getByText('safe').getAttribute('style') ?? '').not.toContain('url')
  })
})
