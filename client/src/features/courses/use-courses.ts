import { useQuery } from '@tanstack/react-query'
import { getMyCourse, getMyCourseProgress, getMyCourses, getMyProgress } from './courses-api'

// React Query: it calls the API, keeps the answer in memory, and gives
// { data, isPending, error } to the page. Same key = same cached answer.

export function useMyCourses() {
  return useQuery({ queryKey: ['me', 'courses'], queryFn: getMyCourses })
}

export function useMyProgress() {
  return useQuery({ queryKey: ['me', 'progress'], queryFn: getMyProgress })
}

export function useMyCourse(courseId: number) {
  return useQuery({ queryKey: ['me', 'courses', courseId], queryFn: () => getMyCourse(courseId) })
}

export function useMyCourseProgress(courseId: number) {
  return useQuery({
    queryKey: ['me', 'courses', courseId, 'progress'],
    queryFn: () => getMyCourseProgress(courseId),
  })
}
