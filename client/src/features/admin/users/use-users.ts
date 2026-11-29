import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { importUsers, listUsers, type RoleFilter } from './users-api'

// every admin query key starts with 'admin': one invalidate reloads them all
export function useUsers(role: RoleFilter) {
  return useQuery({ queryKey: ['admin', 'users', role], queryFn: () => listUsers(role) })
}

export function useImportUsers() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => importUsers(file),
    // new users: the lists (all, students, admins) are out of date
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })
}
