import { describe, it, expect } from 'vitest'
import type { LessonAndContent, LessonBlock } from '@/types/lesson-content'
import { autosaveText, startingPoint } from './draft-state'
import type { LessonDraft } from './draft-api'

const paragraph = (text: string): LessonBlock => ({ type: 'PARAGRAPH', content: { children: [{ type: 'TEXT', text }] } })
const PUBLISHED_AT = '2026-11-29T10:00:00.000Z'

const content: LessonAndContent['content'] = { schemaVersion: 1, updatedAt: PUBLISHED_AT, blocks: [paragraph('published')] }

function draftFrom(baseUpdatedAt: string | null): LessonDraft {
  return { schemaVersion: 1, baseUpdatedAt, updatedAt: '2026-11-30T08:00:00.000Z', blocks: [paragraph('draft')] }
}

describe('startingPoint', () => {
  it('should start from the published content when there is no draft', () => {
    expect(startingPoint(content, null)).toEqual({
      blocks: [paragraph('published')],
      base: PUBLISHED_AT,
      fromDraft: false,
      publishedSince: false,
    })
  })

  it('should start from the draft, based on the version it started from', () => {
    expect(startingPoint(content, draftFrom(PUBLISHED_AT))).toEqual({
      blocks: [paragraph('draft')],
      base: PUBLISHED_AT,
      fromDraft: true,
      publishedSince: false,
    })
  })

  it('should see that the lesson was published again after the draft was started', () => {
    const start = startingPoint(content, draftFrom('2026-11-28T09:00:00.000Z'))

    expect(start.publishedSince).toBe(true)
    expect(start.base).toBe('2026-11-28T09:00:00.000Z') // kept: publishing must get the 409
  })

  it('should compare the instants, not the way they are written', () => {
    expect(startingPoint(content, draftFrom('2026-11-29T10:00:00Z')).publishedSince).toBe(false)
  })

  it('should see a publication when the draft started from a lesson without content', () => {
    expect(startingPoint(content, draftFrom(null)).publishedSince).toBe(true)
  })
})

describe('autosaveText', () => {
  it('should explain the autosave before the first change', () => {
    expect(autosaveText({ kind: 'idle' }, false)).toBe('Your changes are saved as a draft while you type.')
  })

  it('should say that the draft was restored', () => {
    expect(autosaveText({ kind: 'idle' }, true)).toBe('Your draft was restored.')
  })

  it('should follow the save', () => {
    expect(autosaveText({ kind: 'waiting' }, false)).toBe('Unsaved changes…')
    expect(autosaveText({ kind: 'saving' }, false)).toBe('Saving the draft…')
    expect(autosaveText({ kind: 'saved', at: PUBLISHED_AT }, false)).toMatch(/^Draft saved at /)
  })

  it('should give the reason of a failed save', () => {
    expect(autosaveText({ kind: 'failed', message: 'Network down' }, false)).toBe(
      'The draft could not be saved: Network down',
    )
  })
})
