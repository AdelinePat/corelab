import { EditorContent, useEditor, type JSONContent } from '@tiptap/react'
import type { LessonBlock } from '@/types/lesson-content'
import { EditorToolbar } from './EditorToolbar'
import { blocksToDoc, docToBlocks, type DocNode } from './tiptap-convert'
import { EDITOR_EXTENSIONS } from './tiptap-extensions'

type RichTextEditorProps = {
  initialBlocks: LessonBlock[] // read once, when the editor opens
  onChange: (blocks: LessonBlock[]) => void // at each change, already in the lesson format
}

// The Confluence-like editor (TipTap): toolbar + "/" menu. It speaks TipTap JSON inside,
// and our lesson blocks outside, so the server and the draft do not change.
export function RichTextEditor({ initialBlocks, onChange }: RichTextEditorProps) {
  const editor = useEditor({
    extensions: EDITOR_EXTENSIONS,
    content: blocksToDoc(initialBlocks) as JSONContent,
    immediatelyRender: true,
    onUpdate: ({ editor: current }) => onChange(docToBlocks(current.getJSON() as DocNode)),
    editorProps: {
      attributes: { class: 'lesson-editor', 'aria-label': 'Lesson content', role: 'textbox', 'aria-multiline': 'true' },
    },
  })

  return (
    <div className="overflow-hidden rounded-md border border-slate-300 bg-white focus-within:border-primary">
      <EditorToolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  )
}
