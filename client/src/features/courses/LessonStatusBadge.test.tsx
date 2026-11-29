import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { LessonStatus } from './lesson-status'
import { LessonStatusBadge } from './LessonStatusBadge'

describe('LessonStatusBadge', () => {
  it.each<[LessonStatus, string]>([
    ['passed', 'Passed'],
    ['failed', 'Step failed'],
    ['read', 'Read'],
    ['available', 'Available'],
    ['locked', 'Locked'],
    ['scheduled', 'Scheduled'],
  ])('should write the status %s in words (never the colour alone)', (status, label) => {
    render(<LessonStatusBadge status={status} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })
})
