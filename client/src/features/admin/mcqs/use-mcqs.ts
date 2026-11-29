import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './mcqs-api'
import type { McqFields } from './mcqs-api'

export function useMcqs() {
  return useQuery({ queryKey: ['admin', 'mcqs'], queryFn: api.listMcqs })
}

export function useMcq(examId: number) {
  return useQuery({ queryKey: ['admin', 'mcqs', examId], queryFn: () => api.getMcq(examId) })
}

export function useImportMcq() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ lessonId, fields, file }: { lessonId: number; fields: McqFields; file: File }) =>
      api.importMcq(lessonId, fields, file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'mcqs'] }),
  })
}

export function useUpdateThreshold() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ examId, passThreshold }: { examId: number; passThreshold: number }) =>
      api.updateThreshold(examId, passThreshold),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'mcqs'] }),
  })
}
