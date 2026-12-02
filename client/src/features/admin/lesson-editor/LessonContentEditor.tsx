import { useState } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { Blocks } from '@/features/lessons/LessonContent'
import { ApiError } from '@/lib/api-client'
import { useLessonPreview, useUpdateLessonContent } from '../courses/use-admin-courses'
import { autosaveText, startingPoint, type StartingPoint } from './draft-state'
import { useDraftAutosave } from './use-draft-autosave'
import { useDiscardDraft, useLessonDraft } from './use-lesson-draft'
import type { LessonBlock } from '@/types/lesson-content'
import { RichTextEditor } from './RichTextEditor'
import { blocksToDoc, docToBlocks } from './tiptap-convert'

// "edit the content" mode of a lesson: loads the content and its draft, then hands them to the form.
// The changes are saved as a draft while the admin types; the students see them only after "Publish".
export function LessonContentEditor({ lessonId, onDone }: { lessonId: number; onDone: () => void }) {
  const lesson = useLessonPreview(lessonId)
  const draft = useLessonDraft(lessonId)
  if (lesson.isPending || draft.isPending) return <p className="text-slate-600">Loading the content…</p>
  if (lesson.isError) return <FormError {...toFormError(lesson.error)} />
  if (draft.isError) return <FormError {...toFormError(draft.error)} />
  // key: if the content is published again on the server, the form starts again from it
  return (
    <ContentForm
      key={lesson.data.content.updatedAt ?? 'empty'}
      lessonId={lessonId}
      schemaVersion={lesson.data.content.schemaVersion}
      start={startingPoint(lesson.data.content, draft.data)}
      onDone={onDone}
    />
  )
}

type ContentFormProps = { lessonId: number; schemaVersion: number; start: StartingPoint; onDone: () => void }

function ContentForm({ lessonId, schemaVersion, start, onDone }: ContentFormProps) {
  const publish = useUpdateLessonContent(lessonId)
  const discard = useDiscardDraft(lessonId)
  // what the editor holds, in the lesson format. Starts with the draft (or the published content)
  // as the editor will give it back, so that just opening it is not seen as a change.
  const [toSend, setToSend] = useState<LessonBlock[]>(() => docToBlocks(blocksToDoc(start.blocks)))
  const [showPreview, setShowPreview] = useState(false)
  const autosave = useDraftAutosave({ lessonId, schemaVersion, base: start.base, blocks: toSend })
  const hasDraft = start.fromDraft || autosave.state.kind !== 'idle'
  const busy = publish.isPending || discard.isPending

  // stop the autosave and wait for the save being sent, so it cannot bring the draft back afterwards
  async function stopAutosave() {
    autosave.pause()
    const pending = autosave.inFlight()
    if (pending) await pending.catch(() => {})
  }

  async function onPublish() {
    if (toSend.length === 0) return
    await stopAutosave()
    try {
      // the WHOLE content is sent, with the version the draft started from (409 if someone published since)
      await publish.mutateAsync({ schemaVersion, updatedAt: start.base, blocks: toSend })
    } catch {
      autosave.resume() // still editing: keep saving the draft
      return
    }
    // published: the draft is not needed any more (if deleting it fails, it is only left behind)
    await discard.mutateAsync().catch(() => {})
    onDone()
  }

  async function onDiscard() {
    await stopAutosave()
    try {
      await discard.mutateAsync()
      onDone()
    } catch {
      autosave.resume()
    }
  }

  // the draft stays: the admin finds it next time
  function onClose() {
    autosave.flush()
    onDone()
  }

  const conflict = publish.error instanceof ApiError && publish.error.status === 409

  return (
    <div className="flex flex-col gap-4">
      {start.publishedSince && (
        <div role="status" className="rounded-md border border-orange-300 bg-orange-50 p-3 text-sm text-orange-900">
          This lesson was published again after your draft was started. Publishing your draft would erase those changes,
          so it will be refused: copy what you need, then discard the draft to start from the published version.
        </div>
      )}

      <div className="rounded-md border border-sky bg-sky/20 p-3 text-sm text-slate-800">
        <p>
          Write as in a document. Type <kbd className="rounded border border-slate-400 bg-white px-1">/</kbd> for the
          list of blocks (headings, lists, code, image, video, table…). Videos, embedded pages and blocks kept as imported
          are grey boxes: they can be moved or deleted, not edited.
        </p>
        <p>Your changes are kept as a draft: the students see them only after “Publish”.</p>
      </div>

      <RichTextEditor initialBlocks={start.blocks} onChange={setToSend} />

      <div className="flex flex-col gap-2">
        <Button variant="secondary" className="self-start" aria-expanded={showPreview} onClick={() => setShowPreview(!showPreview)}>
          {showPreview ? 'Hide the preview' : 'Preview before publishing'}
        </Button>
        {showPreview && (
          <div className="max-h-96 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-4">
            {toSend.length === 0 ? <p className="text-slate-600">Nothing to show.</p> : <Blocks blocks={toSend} />}
          </div>
        )}
      </div>

      {toSend.length === 0 && (
        <p className="text-sm text-orange-800">A lesson needs at least one block with something in it.</p>
      )}
      {publish.isError &&
        (conflict ? (
          <FormError message="Someone published this lesson while you were editing it. Discard your draft to start from their version (copy what you need first)." />
        ) : (
          <FormError {...toFormError(publish.error)} />
        ))}
      {discard.isError && <FormError {...toFormError(discard.error)} />}

      <p className="text-sm text-slate-600" aria-live="polite">
        {autosaveText(autosave.state, start.fromDraft)}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button onClick={onPublish} disabled={toSend.length === 0 || busy}>
          {publish.isPending ? 'Publishing…' : 'Publish'}
        </Button>
        {hasDraft && (
          <Button variant="secondary" onClick={onDiscard} disabled={busy}>
            {discard.isPending ? 'Discarding…' : 'Discard draft'}
          </Button>
        )}
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Close
        </Button>
      </div>
    </div>
  )
}
