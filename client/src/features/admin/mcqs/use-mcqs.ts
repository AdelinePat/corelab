import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './mcqs-api'
import type { McqFields } from './mcqs-api'

export function useMcqs() {
  return useQuery({ queryKey: ['admin', 'mcqs'], queryFn: api.listMcqs })
}

export function useMcq(examId: number) {
  return useQuery({ queryKey: ['admin', 'mcqs', examId], queryFn: () => api.getMcq(examId) })
}

// the current MCQ of a lesson (admin page of a lesson). 404 = no MCQ: no retry
export function useLessonMcq(lessonId: number) {
  return useQuery({
    queryKey: ['admin', 'lessons', lessonId, 'mcq'],
    queryFn: () => api.getLessonMcq(lessonId),
    retry: false,
  })
}

// an MCQ changed: reload the MCQs page AND the lesson pages
function useReloadMcqs() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'mcqs'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'lessons'] }),
    ])
}

export function useImportMcq() {
  const reload = useReloadMcqs()
  return useMutation({
    mutationFn: ({ lessonId, fields, file }: { lessonId: number; fields: McqFields; file: File }) =>
      api.importMcq(lessonId, fields, file),
    onSuccess: reload,
  })
}

export function useUpdateThreshold() {
  const reload = useReloadMcqs()
  return useMutation({
    mutationFn: ({ examId, passThreshold }: { examId: number; passThreshold: number }) =>
      api.updateThreshold(examId, passThreshold),
    onSuccess: reload,
  })
}
