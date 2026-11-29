import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SubmittedAnswer } from '@/types/student'
import { getMyLessonExam, submitExam } from './exams-api'

export function useMyLessonExam(lessonId: number) {
  return useQuery({
    queryKey: ['me', 'lessons', lessonId, 'exam'],
    queryFn: () => getMyLessonExam(lessonId),
    retry: false, // 404 = this lesson has no MCQ: not an error to retry
  })
}

// useMutation = an action that CHANGES data on the server (useQuery only reads)
export function useSubmitExam() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ examId, answers }: { examId: number; answers: SubmittedAnswer[] }) => submitExam(examId, answers),
    // the progress changed (and maybe the next lesson is unlocked): reload what we had in memory
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  })
}
