import { useQuery } from '@tanstack/react-query'
import { getMyLessonExam } from './exams-api'

export function useMyLessonExam(lessonId: number) {
  return useQuery({
    queryKey: ['me', 'lessons', lessonId, 'exam'],
    queryFn: () => getMyLessonExam(lessonId),
    retry: false, // 404 = this lesson has no MCQ: not an error to retry
  })
}
