import { mergeAttributes, Node } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { Color, TextStyle } from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import { PRESERVED_BLOCK, preservedLabel } from './tiptap-convert'
import { SlashCommand } from './slash-command'

// A block the editor cannot edit (video, embedded page, list or table it cannot hold):
// a grey box that can be moved or deleted, and that keeps the block untouched.
export const PreservedBlock = Node.create({
  name: PRESERVED_BLOCK,
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      block: {
        default: null,
        // kept in the HTML so that copy / paste inside the editor keeps the block
        parseHTML: (element: HTMLElement) => JSON.parse(element.getAttribute('data-block') ?? 'null'),
        renderHTML: (attributes: Record<string, unknown>) => ({ 'data-block': JSON.stringify(attributes.block) }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-preserved-block]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-preserved-block': '' }), preservedLabel(node.attrs.block)]
  },
})

// the caption of an imported table: not editable here, but kept
const LessonTable = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), caption: { default: null, rendered: false } }
  },
})

// only what the lesson format can store: no quote or horizontal rule.
// Underline and strike come with StarterKit; text color = TextStyle + Color; background = Highlight.
export const EDITOR_EXTENSIONS = [
  StarterKit.configure({
    blockquote: false,
    horizontalRule: false,
    link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
  }),
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  Image.configure({ inline: false, allowBase64: false }),
  LessonTable.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  PreservedBlock,
  SlashCommand,
]
