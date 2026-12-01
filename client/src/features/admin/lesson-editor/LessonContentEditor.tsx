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
import { BlockFields } from './BlockFields'
import { moveBlock, newBlock, toEditable, toLessonBlocks, updateBlock, type BlockKind, type EditableBlock } from './block-editing'

// the kinds of block the admin can add (a "raw" block only comes from an imported lesson)
const NEW_KINDS: { kind: Exclude<BlockKind, 'raw'>; label: string }[] = [
  { kind: 'paragraph', label: 'Paragraph' },
  { kind: 'heading', label: 'Heading' },
  { kind: 'list', label: 'List' },
  { kind: 'code', label: 'Code' },
  { kind: 'image', label: 'Image' },
  { kind: 'video', label: 'Video' },
  { kind: 'iframe', label: 'Embed (iframe)' },
  { kind: 'table', label: 'Table' },
]

const KIND_LABELS: Record<BlockKind, string> = {
  paragraph: 'Paragraph',
  heading: 'Heading',
  list: 'List',
  code: 'Code',
  image: 'Image',
  video: 'Video',
  iframe: 'Embed (iframe)',
  table: 'Table',
  raw: 'Kept as imported',
}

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
  // the editable copy, made ONCE from the draft (or the published content when there is no draft)
  const [blocks, setBlocks] = useState<EditableBlock[]>(() => start.blocks.map(toEditable))
  const [showPreview, setShowPreview] = useState(false)
  const [kindToAdd, setKindToAdd] = useState<Exclude<BlockKind, 'raw'>>('paragraph')

  const toSend = toLessonBlocks(blocks)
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
        <p className="font-medium">Formatting in the texts</p>
        <p>
          <code>**bold**</code> · <code>*italic*</code> · <code>`code`</code> · <code>[text](https://link)</code> · a new line
          = a line break. Write <code>\*</code> to show a real star. Empty blocks are not saved. Your changes are kept as a draft: the students see them only after “Publish”.
        </p>
      </div>

      {blocks.length === 0 && <p className="text-slate-600">No block yet: add the first one below.</p>}

      <ol className="flex flex-col gap-3">
        {blocks.map((block, index) => (
          <li key={block.key} className="rounded-md border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-sm">
              <span className="flex-1 font-medium">
                {index + 1}. {KIND_LABELS[block.kind]}
              </span>
              <Button
                variant="secondary"
                className="px-2 py-1"
                aria-label={`Move block ${index + 1} up`}
                disabled={index === 0}
                onClick={() => setBlocks(moveBlock(blocks, index, -1))}
              >
                ↑
              </Button>
              <Button
                variant="secondary"
                className="px-2 py-1"
                aria-label={`Move block ${index + 1} down`}
                disabled={index === blocks.length - 1}
                onClick={() => setBlocks(moveBlock(blocks, index, 1))}
              >
                ↓
              </Button>
              <Button
                variant="secondary"
                className="px-2 py-1"
                aria-label={`Delete block ${index + 1}`}
                onClick={() => setBlocks(blocks.filter((other) => other.key !== block.key))}
              >
                Delete
              </Button>
            </div>
            <div className="p-3">
              <BlockFields block={block} onChange={(changed) => setBlocks(updateBlock(blocks, changed))} />
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          <span className="font-medium">New block</span>
          <select
            value={kindToAdd}
            onChange={(event) => setKindToAdd(event.target.value as Exclude<BlockKind, 'raw'>)}
            className="h-10 rounded-md border border-slate-400 bg-white px-2"
          >
            {NEW_KINDS.map((option) => (
              <option key={option.kind} value={option.kind}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <Button variant="secondary" onClick={() => setBlocks([...blocks, newBlock(kindToAdd)])}>
          + Add a block
        </Button>
      </div>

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
