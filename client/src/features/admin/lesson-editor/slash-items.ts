// The "/" menu of the editor: what it offers, and how a search filters it.
// The actions themselves are in slash-command.ts (they need the editor).

export type SlashItemId =
  | 'paragraph'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'bulletList'
  | 'orderedList'
  | 'codeBlock'
  | 'image'
  | 'video'
  | 'iframe'
  | 'table'

export type SlashItem = { id: SlashItemId; title: string; hint: string; keywords: string[] }

export const SLASH_ITEMS: SlashItem[] = [
  { id: 'paragraph', title: 'Text', hint: 'A plain paragraph', keywords: ['paragraph', 'texte', 'paragraphe'] },
  { id: 'heading1', title: 'Heading 1', hint: 'Big section title', keywords: ['h1', 'title', 'titre'] },
  { id: 'heading2', title: 'Heading 2', hint: 'Medium section title', keywords: ['h2', 'title', 'titre'] },
  { id: 'heading3', title: 'Heading 3', hint: 'Small section title', keywords: ['h3', 'title', 'titre'] },
  { id: 'bulletList', title: 'Bullet list', hint: 'A list with dots', keywords: ['ul', 'list', 'liste', 'puces'] },
  { id: 'orderedList', title: 'Numbered list', hint: 'A list with numbers', keywords: ['ol', 'list', 'liste', 'numéros'] },
  { id: 'codeBlock', title: 'Code', hint: 'A block of code', keywords: ['code', 'pre', 'snippet'] },
  { id: 'image', title: 'Image', hint: 'An image from its address', keywords: ['image', 'picture', 'img', 'photo'] },
  { id: 'video', title: 'Video', hint: 'A video file from its address', keywords: ['video', 'vidéo', 'mp4'] },
  { id: 'iframe', title: 'Embed', hint: 'A page shown inside the lesson', keywords: ['iframe', 'embed', 'youtube'] },
  { id: 'table', title: 'Table', hint: 'A 3 × 3 table with a header row', keywords: ['table', 'tableau', 'grid'] },
]

// what is typed after "/" → the matching items (all of them for an empty search)
export function filterSlashItems(items: SlashItem[], query: string): SlashItem[] {
  const search = query.trim().toLowerCase()
  if (search === '') return items
  return items.filter(
    (item) => item.title.toLowerCase().includes(search) || item.keywords.some((keyword) => keyword.startsWith(search)),
  )
}
