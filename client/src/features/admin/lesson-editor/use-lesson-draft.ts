import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './draft-api'
import type { DraftSave } from './draft-api'

// under ['admin', 'lessons', lessonId]: reloading the lesson reloads its draft too
function draftKey(lessonId: number) {
  return ['admin', 'lessons', lessonId, 'draft']
}

export function useLessonDraft(lessonId: number) {
  return useQuery({ queryKey: draftKey(lessonId), queryFn: () => api.getLessonDraft(lessonId) })
}

// the autosave: no reload after it, the form already shows what was saved
export function useSaveDraft(lessonId: number) {
  return useMutation({ mutationFn: (save: DraftSave) => api.saveLessonDraft(lessonId, save) })
}

export function useDiscardDraft(lessonId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.discardLessonDraft(lessonId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: draftKey(lessonId) }),
  })
}
