import { useQuery } from '@tanstack/react-query'
import { getMyLesson } from './lessons-api'

export function useMyLesson(courseId: number, lessonId: number) {
  return useQuery({
    queryKey: ['me', 'courses', courseId, 'lessons', lessonId],
    queryFn: () => getMyLesson(courseId, lessonId),
    retry: false, // a 404 (locked lesson) will not change by retrying
  })
}
