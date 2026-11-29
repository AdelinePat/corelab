import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './courses-api'
import type { AdminLesson, LessonFields } from './courses-api'

// ['admin', 'courses'] is also the key of the course list used on the class page:
// a new course appears there too.
export function useCreateCourse() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.createCourse,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'courses'] }),
  })
}

export function useCourse(courseId: number) {
  return useQuery({ queryKey: ['admin', 'courses', courseId], queryFn: () => api.getCourse(courseId) })
}

export function useCourseLessons(courseId: number) {
  return useQuery({
    queryKey: ['admin', 'courses', courseId, 'lessons'],
    queryFn: () => api.listCourseLessons(courseId),
    retry: false, // the route may not exist yet: no need to ask twice
    enabled: courseId > 0, // no course chosen yet (import form of the MCQs): no request
  })
}

export function useLessonPreview(lessonId: number) {
  return useQuery({ queryKey: ['admin', 'lessons', lessonId], queryFn: () => api.getLessonForAdmin(lessonId) })
}

// after a change, reload the lessons of the course AND the class pages (their lessons lists)
function useReloadCourse(courseId: number) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'courses', courseId] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'classes'] }),
    ])
}

export function useImportLesson(courseId: number) {
  const reload = useReloadCourse(courseId)
  return useMutation({
    mutationFn: ({ fields, file }: { fields: LessonFields; file: File }) => api.importLesson(courseId, fields, file),
    onSuccess: reload,
  })
}

export function useUpdateLesson(courseId: number) {
  const reload = useReloadCourse(courseId)
  return useMutation({
    mutationFn: ({ lesson, fields }: { lesson: AdminLesson; fields: LessonFields }) => api.updateLesson(lesson, fields),
    onSuccess: reload,
  })
}
