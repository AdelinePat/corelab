import { useState } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { Blocks } from '@/features/lessons/LessonContent'
import { ApiError } from '@/lib/api-client'
import type { LessonAndContent } from '@/types/lesson-content'
import { useLessonPreview, useUpdateLessonContent } from '../courses/use-admin-courses'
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

// "edit the content" mode of a lesson: loads the content, then hands it to the form.
export function LessonContentEditor({ lessonId, onDone }: { lessonId: number; onDone: () => void }) {
  const lesson = useLessonPreview(lessonId)
  if (lesson.isPending) return <p className="text-slate-600">Loading the content…</p>
  if (lesson.isError) return <FormError {...toFormError(lesson.error)} />
  // key: if the content changes on the server, the form starts again from the new version
  return (
    <ContentForm
      key={lesson.data.content.updatedAt ?? 'empty'}
      lessonId={lessonId}
      content={lesson.data.content}
      onDone={onDone}
    />
  )
}

type ContentFormProps = { lessonId: number; content: LessonAndContent['content']; onDone: () => void }

function ContentForm({ lessonId, content, onDone }: ContentFormProps) {
  const save = useUpdateLessonContent(lessonId)
  // the editable copy, made ONCE from the content of the server
  const [blocks, setBlocks] = useState<EditableBlock[]>(() => content.blocks.map(toEditable))
  const [showPreview, setShowPreview] = useState(false)
  const [kindToAdd, setKindToAdd] = useState<Exclude<BlockKind, 'raw'>>('paragraph')

  const toSend = toLessonBlocks(blocks)

  function onSave() {
    if (toSend.length === 0) return
    save.mutate(
      // the WHOLE content is sent: the server replaces the lesson with it
      { schemaVersion: content.schemaVersion, updatedAt: content.updatedAt, blocks: toSend },
      { onSuccess: onDone },
    )
  }

  const conflict = save.error instanceof ApiError && save.error.status === 409

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border border-sky bg-sky/20 p-3 text-sm text-slate-800">
        <p className="font-medium">Formatting in the texts</p>
        <p>
          <code>**bold**</code> · <code>*italic*</code> · <code>`code`</code> · <code>[text](https://link)</code> · a new line
          = a line break. Write <code>\*</code> to show a real star. Empty blocks are not saved.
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
          {showPreview ? 'Hide the preview' : 'Preview before saving'}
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
      {save.isError &&
        (conflict ? (
          <FormError message="Someone saved this lesson while you were editing it. Cancel, then open the editor again to start from their version." />
        ) : (
          <FormError {...toFormError(save.error)} />
        ))}

      <div className="flex flex-wrap gap-2">
        <Button onClick={onSave} disabled={toSend.length === 0 || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save the content'}
        </Button>
        <Button variant="secondary" onClick={onDone} disabled={save.isPending}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
