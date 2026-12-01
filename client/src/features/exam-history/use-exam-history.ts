import { useQuery } from '@tanstack/react-query'
import * as api from './exam-history-api'

// under ['me']: submitting an MCQ invalidates ['me'], so the history reloads by itself
export function useMyExamHistory() {
  return useQuery({ queryKey: ['me', 'exam-history'], queryFn: api.getMyExamHistory })
}

export function useStudentExamHistory(userId: number) {
  return useQuery({
    queryKey: ['admin', 'users', userId, 'exam-history'],
    queryFn: () => api.getStudentExamHistory(userId),
  })
}

export function useExamAttemptDetail(attemptId: number) {
  return useQuery({
    queryKey: ['admin', 'attempts', attemptId],
    queryFn: () => api.getExamAttemptDetail(attemptId),
  })
}
