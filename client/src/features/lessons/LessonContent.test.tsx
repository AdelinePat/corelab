import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { LessonBlock } from '@/types/lesson-content'
import { Blocks } from './LessonContent'

describe('Blocks', () => {
  it('should show headings, paragraphs and formatted text', () => {
    const blocks: LessonBlock[] = [
      { type: 'HEADING', content: { level: 2, children: [{ type: 'TEXT', text: 'What is PHP?' }] } },
      {
        type: 'PARAGRAPH',
        content: {
          children: [
            { type: 'TEXT', text: 'PHP is ' },
            { type: 'BOLD', children: [{ type: 'TEXT', text: 'a language' }] },
          ],
        },
      },
    ]
    render(<Blocks blocks={blocks} />)

    expect(screen.getByRole('heading', { level: 2, name: 'What is PHP?' })).toBeInTheDocument()
    expect(screen.getByText('a language').tagName).toBe('STRONG')
  })

  it('should open links in a new tab without giving access to this page', () => {
    const blocks: LessonBlock[] = [
      {
        type: 'PARAGRAPH',
        content: { children: [{ type: 'LINK', href: 'https://php.net', children: [{ type: 'TEXT', text: 'docs' }] }] },
      },
    ]
    render(<Blocks blocks={blocks} />)

    const link = screen.getByRole('link', { name: 'docs' })
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('should show code as text, never as HTML', () => {
    const blocks: LessonBlock[] = [{ type: 'CODE_BLOCK', content: { language: 'html', code: '<script>alert(1)</script>' } }]
    const { container } = render(<Blocks blocks={blocks} />)

    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument()
    expect(container.querySelector('script')).toBeNull()
  })

  it('should show nested lists', () => {
    const blocks: LessonBlock[] = [
      {
        type: 'LIST',
        content: {
          isOrdered: true,
          items: [{ blocks: [{ type: 'PARAGRAPH', content: { children: [{ type: 'TEXT', text: 'first' }] } }] }],
        },
      },
    ]
    render(<Blocks blocks={blocks} />)

    expect(screen.getByRole('list').tagName).toBe('OL')
    expect(screen.getByText('first')).toBeInTheDocument()
  })
})
