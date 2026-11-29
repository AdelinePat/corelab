import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './classes-api'

// Query keys: everything about one class starts with ['admin', 'classes', classId],
// so one invalidate after a change reloads the class, its members and its courses.
const classKey = (classId: number) => ['admin', 'classes', classId]

export function useClasses() {
  return useQuery({ queryKey: ['admin', 'classes'], queryFn: api.listClasses })
}

export function useClass(classId: number) {
  return useQuery({ queryKey: classKey(classId), queryFn: () => api.getClass(classId) })
}

export function useAllCourses() {
  return useQuery({ queryKey: ['admin', 'courses'], queryFn: api.listAllCourses })
}

export function useClassCourses(classId: number) {
  return useQuery({ queryKey: [...classKey(classId), 'courses'], queryFn: () => api.listClassCourses(classId) })
}

export function useClassCourseLessons(classId: number, courseId: number) {
  return useQuery({
    queryKey: [...classKey(classId), 'courses', courseId, 'lessons'],
    queryFn: () => api.listClassCourseLessons(classId, courseId),
  })
}

export function useCreateClass() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => api.createClass(name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'classes'] }),
  })
}

export function useRenameClass(classId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => api.renameClass(classId, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'classes'] }), // the list and this class
  })
}

// one hook for every change inside a class: add/remove members, assign/unassign
// courses, release dates. They all reload the same class data afterwards.
export function useClassChange<TInput>(classId: number, change: (input: TInput) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: change,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: classKey(classId) }),
  })
}
