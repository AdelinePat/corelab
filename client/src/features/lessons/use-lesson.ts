import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getMyLesson, markLessonRead } from './lessons-api'

export function useMyLesson(courseId: number, lessonId: number) {
  return useQuery({
    queryKey: ['me', 'courses', courseId, 'lessons', lessonId],
    queryFn: () => getMyLesson(courseId, lessonId),
    retry: false, // a 404 (locked lesson) will not change by retrying
  })
}

// "Mark as read": the progress of the course changes, so everything under ['me'] is reloaded
export function useMarkLessonRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (lessonId: number) => markLessonRead(lessonId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  })
}
