import type { LessonAndContent, LessonBlock } from '@/types/lesson-content'
import type { LessonDraft } from './draft-api'

export const AUTOSAVE_DELAY_MS = 2000 // saved 2 s after the admin stops typing

export type StartingPoint = {
  blocks: LessonBlock[]
  // the published version the editing is based on: sent with "Publish" (conflict check)
  base: string | null
  fromDraft: boolean
  // the lesson was published again after the draft was started: "Publish" will get a 409
  publishedSince: boolean
}

function sameInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b
  return new Date(a).getTime() === new Date(b).getTime()
}

// where the editor starts: the draft when there is one, otherwise the published content
export function startingPoint(content: LessonAndContent['content'], draft: LessonDraft | null): StartingPoint {
  if (draft === null) {
    return { blocks: content.blocks, base: content.updatedAt, fromDraft: false, publishedSince: false }
  }
  return {
    blocks: draft.blocks,
    base: draft.baseUpdatedAt,
    fromDraft: true,
    publishedSince: !sameInstant(draft.baseUpdatedAt, content.updatedAt),
  }
}

export type AutosaveState =
  | { kind: 'idle' } // nothing changed yet
  | { kind: 'waiting' } // changes not sent yet (the admin is typing)
  | { kind: 'saving' }
  | { kind: 'saved'; at: string }
  | { kind: 'failed'; message: string }

// the small line under the editor
export function autosaveText(state: AutosaveState, fromDraft: boolean): string {
  switch (state.kind) {
    case 'idle':
      return fromDraft ? 'Your draft was restored.' : 'Your changes are saved as a draft while you type.'
    case 'waiting':
      return 'Unsaved changes…'
    case 'saving':
      return 'Saving the draft…'
    case 'saved':
      return `Draft saved at ${new Date(state.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
    case 'failed':
      return `The draft could not be saved: ${state.message}`
  }
}
