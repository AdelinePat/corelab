// The content of a lesson, as the server stores it (MongoDB) and sends it.
// Same shapes as the server's lesson content schema.
// The server already checked every URL (safe protocols only).

export type InlineNode =
  | { type: 'TEXT'; text: string }
  | { type: 'LINE_BREAK' }
  | { type: 'LINK'; href: string; children: InlineNode[] }
  | { type: 'BOLD' | 'ITALIC' | 'CODE' | 'UNDERLINE' | 'CROSSED'; children: InlineNode[] }
  // COLOR = color of the text, HIGHLIGHT = color behind it. Always "#rrggbb" (checked by the server)
  | { type: 'COLOR' | 'HIGHLIGHT'; color: string; children: InlineNode[] }

export type TableCell = {
  isHeader: boolean
  colSpan: number
  rowSpan: number
  blocks: LessonBlock[]
}

export type LessonBlock =
  | { type: 'PARAGRAPH'; content: { children: InlineNode[] } }
  | { type: 'HEADING'; content: { level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[] } }
  | { type: 'IMAGE'; content: { src: string; alt: string } }
  | { type: 'VIDEO'; content: { sources: { src: string; mimeType: string | null }[] } }
  | { type: 'IFRAME'; content: { src: string } }
  | { type: 'LIST'; content: { isOrdered: boolean; items: { blocks: LessonBlock[] }[] } }
  | { type: 'CODE_BLOCK'; content: { language: string | null; code: string } }
  | { type: 'TABLE'; content: { caption: InlineNode[] | null; rows: { cells: TableCell[] }[] } }

// GET /api/me/courses/:courseId/lessons/:lessonId
export type LessonAndContent = {
  metadata: {
    id: number
    courseId: number
    title: string
    position: number
    availableFrom: string | null
  }
  content: {
    schemaVersion: number
    updatedAt: string | null // null = the lesson has no content yet
    blocks: LessonBlock[]
  }
}
