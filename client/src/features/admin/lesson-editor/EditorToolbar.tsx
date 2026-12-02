import type { ReactNode } from 'react'
import { useEditorState, type Editor } from '@tiptap/react'
import { editLink, runEditorAction } from './editor-actions'
import { HIGHLIGHT_COLORS, TEXT_COLORS } from './text-colors'

type ToolButtonProps = { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }

function ToolButton({ label, active = false, disabled = false, onClick, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // mousedown: act before the editor loses the selection
      onMouseDown={(event) => {
        event.preventDefault()
        onClick()
      }}
      className={`min-w-8 rounded px-2 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? 'bg-primary text-white' : 'text-slate-800 hover:bg-slate-200'
      }`}
    >
      {children}
    </button>
  )
}

type SwatchesProps = {
  label: string
  colors: { name: string; value: string }[]
  current: string | null // the color of the selection, shown as pressed
  onPick: (color: string) => void
  onClear: () => void
}

// a row of small color squares, and "×" to remove the color
function Swatches({ label, colors, current, onPick, onClear }: SwatchesProps) {
  return (
    <span role="group" aria-label={label} className="flex items-center gap-0.5">
      <span className="mr-1 text-xs text-slate-500">{label}</span>
      {colors.map((color) => (
        <button
          key={color.value}
          type="button"
          title={`${label}: ${color.name}`}
          aria-label={`${label}: ${color.name}`}
          aria-pressed={current === color.value}
          onMouseDown={(event) => {
            event.preventDefault()
            onPick(color.value)
          }}
          className={`h-5 w-5 rounded border ${current === color.value ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-300'}`}
          style={{ backgroundColor: color.value }}
        />
      ))}
      <button
        type="button"
        title={`No ${label.toLowerCase()}`}
        aria-label={`No ${label.toLowerCase()}`}
        onMouseDown={(event) => {
          event.preventDefault()
          onClear()
        }}
        className="h-5 w-5 rounded border border-slate-300 text-xs leading-none text-slate-600 hover:bg-slate-200"
      >
        ×
      </button>
    </span>
  )
}

function Separator() {
  return <span aria-hidden className="mx-1 h-5 w-px bg-slate-300" />
}

// the bar above the editor (like Confluence): formatting, blocks, and the table tools when in a table
export function EditorToolbar({ editor }: { editor: Editor }) {
  // the editor does not re-render React at each change: this reads only what the bar needs
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      code: current.isActive('code'),
      underline: current.isActive('underline'),
      strike: current.isActive('strike'),
      textColor: (current.getAttributes('textStyle').color as string | undefined) ?? null,
      highlightColor: current.isActive('highlight')
        ? ((current.getAttributes('highlight').color as string | undefined) ?? null)
        : null,
      link: current.isActive('link'),
      heading1: current.isActive('heading', { level: 1 }),
      heading2: current.isActive('heading', { level: 2 }),
      heading3: current.isActive('heading', { level: 3 }),
      bulletList: current.isActive('bulletList'),
      orderedList: current.isActive('orderedList'),
      codeBlock: current.isActive('codeBlock'),
      table: current.isActive('table'),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  })

  const chain = () => editor.chain().focus()

  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 px-2 py-1">
      <ToolButton label="Undo" disabled={!state.canUndo} onClick={() => chain().undo().run()}>
        ↶
      </ToolButton>
      <ToolButton label="Redo" disabled={!state.canRedo} onClick={() => chain().redo().run()}>
        ↷
      </ToolButton>
      <Separator />
      <ToolButton label="Heading 1" active={state.heading1} onClick={() => chain().toggleHeading({ level: 1 }).run()}>
        H1
      </ToolButton>
      <ToolButton label="Heading 2" active={state.heading2} onClick={() => chain().toggleHeading({ level: 2 }).run()}>
        H2
      </ToolButton>
      <ToolButton label="Heading 3" active={state.heading3} onClick={() => chain().toggleHeading({ level: 3 }).run()}>
        H3
      </ToolButton>
      <Separator />
      <ToolButton label="Bold" active={state.bold} onClick={() => chain().toggleBold().run()}>
        <strong>B</strong>
      </ToolButton>
      <ToolButton label="Italic" active={state.italic} onClick={() => chain().toggleItalic().run()}>
        <em>I</em>
      </ToolButton>
      <ToolButton label="Underline" active={state.underline} onClick={() => chain().toggleUnderline().run()}>
        <u>U</u>
      </ToolButton>
      <ToolButton label="Strikethrough" active={state.strike} onClick={() => chain().toggleStrike().run()}>
        <s>S</s>
      </ToolButton>
      <ToolButton label="Inline code" active={state.code} onClick={() => chain().toggleCode().run()}>
        <code>{'<>'}</code>
      </ToolButton>
      <ToolButton label="Link" active={state.link} onClick={() => editLink(editor)}>
        🔗
      </ToolButton>
      <Separator />
      <Swatches
        label="Text color"
        colors={TEXT_COLORS}
        current={state.textColor}
        onPick={(color) => chain().setColor(color).run()}
        onClear={() => chain().unsetColor().run()}
      />
      <Separator />
      <Swatches
        label="Highlight"
        colors={HIGHLIGHT_COLORS}
        current={state.highlightColor}
        onPick={(color) => chain().setHighlight({ color }).run()}
        onClear={() => chain().unsetHighlight().run()}
      />
      <Separator />
      <ToolButton label="Bullet list" active={state.bulletList} onClick={() => chain().toggleBulletList().run()}>
        • List
      </ToolButton>
      <ToolButton label="Numbered list" active={state.orderedList} onClick={() => chain().toggleOrderedList().run()}>
        1. List
      </ToolButton>
      <ToolButton label="Code block" active={state.codeBlock} onClick={() => chain().toggleCodeBlock().run()}>
        {'{ }'}
      </ToolButton>
      <Separator />
      <ToolButton label="Image" onClick={() => runEditorAction(editor, 'image')}>
        Image
      </ToolButton>
      <ToolButton label="Video" onClick={() => runEditorAction(editor, 'video')}>
        Video
      </ToolButton>
      <ToolButton label="Embed" onClick={() => runEditorAction(editor, 'iframe')}>
        Embed
      </ToolButton>
      <ToolButton label="Table" active={state.table} onClick={() => runEditorAction(editor, 'table')}>
        Table
      </ToolButton>
      {state.table && (
        <>
          <Separator />
          <ToolButton label="Add a row below" onClick={() => chain().addRowAfter().run()}>
            + Row
          </ToolButton>
          <ToolButton label="Delete the row" onClick={() => chain().deleteRow().run()}>
            − Row
          </ToolButton>
          <ToolButton label="Add a column on the right" onClick={() => chain().addColumnAfter().run()}>
            + Column
          </ToolButton>
          <ToolButton label="Delete the column" onClick={() => chain().deleteColumn().run()}>
            − Column
          </ToolButton>
          <ToolButton label="Header row on / off" onClick={() => chain().toggleHeaderRow().run()}>
            Header
          </ToolButton>
          <ToolButton label="Delete the table" onClick={() => chain().deleteTable().run()}>
            Delete table
          </ToolButton>
        </>
      )}
    </div>
  )
}
