import type { Editor } from '@tiptap/react'
import type { LessonBlock } from '@/types/lesson-content'
import { PRESERVED_BLOCK } from './tiptap-convert'
import type { SlashItemId } from './slash-items'

// asks for an address; null when the admin cancels or leaves it empty
export function askUrl(label: string, current = 'https://'): string | null {
  const answer = window.prompt(label, current)
  if (answer === null) return null
  const url = answer.trim()
  return url === '' || url === 'https://' ? null : url
}

function insertPreserved(editor: Editor, block: LessonBlock) {
  editor.chain().focus().insertContent({ type: PRESERVED_BLOCK, attrs: { block } }).run()
}

// one action of the "/" menu or of the toolbar, on the current position
export function runEditorAction(editor: Editor, id: SlashItemId) {
  const chain = editor.chain().focus()
  switch (id) {
    case 'paragraph':
      chain.setParagraph().run()
      return
    case 'heading1':
      chain.setHeading({ level: 1 }).run()
      return
    case 'heading2':
      chain.setHeading({ level: 2 }).run()
      return
    case 'heading3':
      chain.setHeading({ level: 3 }).run()
      return
    case 'bulletList':
      chain.toggleBulletList().run()
      return
    case 'orderedList':
      chain.toggleOrderedList().run()
      return
    case 'codeBlock':
      chain.toggleCodeBlock().run()
      return
    case 'table':
      chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
      return
    case 'image': {
      const src = askUrl('Address of the image (https://…)')
      if (!src) return
      const alt = window.prompt('Short description of the image (for screen readers)', '') ?? ''
      chain.setImage({ src, alt: alt.trim() }).run()
      return
    }
    case 'video': {
      const src = askUrl('Address of the video file (https://…)')
      if (src) insertPreserved(editor, { type: 'VIDEO', content: { sources: [{ src, mimeType: null }] } })
      return
    }
    case 'iframe': {
      const src = askUrl('Address of the page to embed (https://…)')
      if (src) insertPreserved(editor, { type: 'IFRAME', content: { src } })
      return
    }
  }
}

// toolbar "Link": add, change or remove the link of the selection
export function editLink(editor: Editor) {
  const current = editor.getAttributes('link').href as string | undefined
  const answer = window.prompt('Address of the link (empty = remove the link)', current ?? 'https://')
  if (answer === null) return
  const href = answer.trim()
  const chain = editor.chain().focus().extendMarkRange('link')
  if (href === '' || href === 'https://') chain.unsetLink().run()
  else chain.setLink({ href }).run()
}
