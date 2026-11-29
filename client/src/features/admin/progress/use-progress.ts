import { useQuery } from '@tanstack/react-query'
import { getClassProgress, getStudentProgress } from './progress-api'

export function useClassProgress(classId: number | null) {
  return useQuery({
    queryKey: ['admin', 'classes', classId, 'progress'],
    queryFn: () => getClassProgress(classId as number),
    enabled: classId !== null, // no class chosen yet: no request
  })
}

export function useStudentProgress(userId: number) {
  return useQuery({ queryKey: ['admin', 'users', userId, 'progress'], queryFn: () => getStudentProgress(userId) })
}
