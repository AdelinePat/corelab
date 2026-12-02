import { Extension, ReactRenderer } from '@tiptap/react'
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion'
import { runEditorAction } from './editor-actions'
import { filterSlashItems, SLASH_ITEMS, type SlashItem } from './slash-items'
import { SlashMenu, type SlashMenuProps } from './SlashMenu'

// shows the menu at the place of the "/" and moves the selection with the arrow keys
function renderSlashMenu() {
  let renderer: ReactRenderer<unknown, SlashMenuProps> | null = null
  let current: SuggestionProps<SlashItem, SlashItem> | null = null
  let selected = 0

  function menuProps(): SlashMenuProps {
    return { items: current?.items ?? [], selected, onPick: (item) => current?.command(item) }
  }

  function place() {
    const rect = current?.clientRect?.()
    if (!rect || !renderer) return
    const element = renderer.element as HTMLElement
    element.style.position = 'fixed'
    element.style.left = `${rect.left}px`
    element.style.top = `${rect.bottom + 4}px`
    element.style.zIndex = '50'
  }

  return {
    onStart(props: SuggestionProps<SlashItem, SlashItem>) {
      current = props
      selected = 0
      renderer = new ReactRenderer(SlashMenu, { props: menuProps(), editor: props.editor })
      document.body.appendChild(renderer.element)
      place()
    },
    onUpdate(props: SuggestionProps<SlashItem, SlashItem>) {
      current = props
      selected = 0
      renderer?.updateProps(menuProps())
      place()
    },
    onKeyDown({ event }: SuggestionKeyDownProps) {
      const count = current?.items.length ?? 0
      if (count === 0) return false
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        selected = (selected + (event.key === 'ArrowDown' ? 1 : count - 1)) % count
        renderer?.updateProps(menuProps())
        return true
      }
      if (event.key === 'Enter') {
        current?.command(current.items[selected])
        return true
      }
      return false // Escape and the rest: the default behaviour
    },
    onExit() {
      renderer?.element.remove()
      renderer?.destroy()
      renderer = null
      current = null
    },
  }
}

// "/" at the start of a word opens the menu; picking an item replaces "/word" by the block
export const SlashCommand = Extension.create({
  name: 'slashCommand',

  addProseMirrorPlugins() {
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        char: '/',
        items: ({ query }) => filterSlashItems(SLASH_ITEMS, query),
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run()
          runEditorAction(editor, props.id)
        },
        render: renderSlashMenu,
      }),
    ]
  },
})
