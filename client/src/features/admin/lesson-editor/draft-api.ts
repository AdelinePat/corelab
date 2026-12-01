import { ApiError, apiRequest } from '@/lib/api-client'
import type { ApiResponse } from '@/types/api-helpers'
import type { LessonBlock } from '@/types/lesson-content'

// The work in progress of the admin on a lesson: saved by itself while they type,
// invisible to the students until "Publish".
// The server checked the shape of the blocks: they are lesson blocks, maybe unfinished.
export type LessonDraft = Omit<ApiResponse<'/api/lessons/{lessonId}/draft', 'get'>, 'blocks'> & {
  blocks: LessonBlock[]
}

// baseUpdatedAt = updatedAt of the published content the draft started from
export type DraftSave = { schemaVersion: number; baseUpdatedAt: string | null; blocks: LessonBlock[] }

// GET /api/lessons/:lessonId/draft → the draft, null when there is none (404: a normal case here)
export async function getLessonDraft(lessonId: number): Promise<LessonDraft | null> {
  try {
    return await apiRequest<LessonDraft>(`/api/lessons/${lessonId}/draft`)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

// PUT /api/lessons/:lessonId/draft → creates or replaces the draft
export function saveLessonDraft(lessonId: number, save: DraftSave): Promise<LessonDraft> {
  return apiRequest<LessonDraft>(`/api/lessons/${lessonId}/draft`, { method: 'PUT', json: save })
}

// DELETE /api/lessons/:lessonId/draft → 204, even when there was no draft
export function discardLessonDraft(lessonId: number): Promise<void> {
  return apiRequest<void>(`/api/lessons/${lessonId}/draft`, { method: 'DELETE' })
}
