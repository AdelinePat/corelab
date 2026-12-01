import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './courses-api'
import type { AdminLesson, LessonContentUpdate, LessonFields } from './courses-api'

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
    enabled: courseId > 0, // not a valid id in the URL: no request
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

// save the whole content of a lesson, then reload it: the server sends back a cleaned
// version (trimmed texts, empty parts removed), and the preview must show that one
export function useUpdateLessonContent(lessonId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (update: LessonContentUpdate) => api.updateLessonContent(lessonId, update),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'lessons', lessonId] }),
  })
}

// the copy can land in any course: reload every course (lists and lessons),
// the class pages and the MCQ list (the copy may come with an MCQ)
export function useDuplicateLesson() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ lessonId, courseId }: { lessonId: number; courseId: number }) =>
      api.duplicateLesson(lessonId, courseId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'courses'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'classes'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'mcqs'] }),
      ]),
  })
}
