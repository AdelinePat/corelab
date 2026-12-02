import { useEffect, useRef, useState } from 'react'
import { toFormError } from '@/features/auth/error-message'
import type { LessonBlock } from '@/types/lesson-content'
import { AUTOSAVE_DELAY_MS, type AutosaveState } from './draft-state'
import { useSaveDraft } from './use-lesson-draft'

type AutosaveOptions = { lessonId: number; schemaVersion: number; base: string | null; blocks: LessonBlock[] }

// Saves the blocks as a draft AUTOSAVE_DELAY_MS after the last change (debounce):
// one request when the admin stops typing, not one per key.
// pause() stops it (before "Publish" / "Discard draft"), resume() starts it again.
export function useDraftAutosave({ lessonId, schemaVersion, base, blocks }: AutosaveOptions) {
  const save = useSaveDraft(lessonId)
  const { mutateAsync } = save
  const json = JSON.stringify(blocks)
  // what the server has: at the start, the blocks the editor was opened with
  const [sentJson, setSentJson] = useState(json)
  const [lastSave, setLastSave] = useState<AutosaveState>({ kind: 'idle' })
  const [paused, setPaused] = useState(false)
  const pausedNow = useRef(false) // read by a timer that is already running
  const inFlight = useRef<Promise<unknown> | null>(null)

  function send(blocksJson: string): Promise<unknown> {
    return mutateAsync({ schemaVersion, baseUpdatedAt: base, blocks: JSON.parse(blocksJson) })
      .then((draft) => setLastSave({ kind: 'saved', at: draft.updatedAt }))
      .catch((error: unknown) => setLastSave({ kind: 'failed', message: toFormError(error).message }))
  }

  useEffect(() => {
    if (paused || json === sentJson) return
    const timer = setTimeout(() => {
      if (pausedNow.current) return
      setSentJson(json)
      inFlight.current = send(json)
    }, AUTOSAVE_DELAY_MS)
    return () => clearTimeout(timer) // a new change before the end: the 2 s start again
    // send() only uses values that are already in this list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [json, sentJson, paused, schemaVersion, base, mutateAsync])

  let state: AutosaveState = lastSave
  if (json !== sentJson && !paused) state = { kind: 'waiting' }
  else if (save.isPending) state = { kind: 'saving' }

  return {
    state,
    pause: () => {
      pausedNow.current = true
      setPaused(true)
    },
    resume: () => {
      pausedNow.current = false
      setPaused(false)
    },
    // "Close": send now the changes still waiting for their 2 s, so nothing is lost
    flush: () => {
      if (pausedNow.current || json === sentJson) return
      setSentJson(json)
      inFlight.current = send(json)
    },
    // the save being sent, if any: wait for it before deleting the draft
    // (otherwise it could arrive after the delete and bring the draft back)
    inFlight: (): Promise<unknown> | null => (save.isPending ? inFlight.current : null),
  }
}
