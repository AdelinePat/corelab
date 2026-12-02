import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { importUsers, listStudentsWithoutClass, listUsers, resendInvite, type RoleFilter } from './users-api'

// every admin query key starts with 'admin': one invalidate reloads them all
export function useUsers(role: RoleFilter) {
  return useQuery({ queryKey: ['admin', 'users', role], queryFn: () => listUsers(role) })
}

// under ['admin', 'users']: an import, or a change of class members, reloads it too
export function useStudentsWithoutClass() {
  return useQuery({ queryKey: ['admin', 'users', 'without-class'], queryFn: listStudentsWithoutClass })
}

export function useImportUsers() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => importUsers(file),
    // new users: the lists (all, students, admins) are out of date
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })
}

// a new password link by email: nothing to reload, the page says if it left
export function useResendInvite() {
  return useMutation({ mutationFn: (userId: number) => resendInvite(userId) })
}
