import type { AdminUser } from '@/types/admin'

// what the admin types in the search box: name or email, any case, any order
// ("smith alice" finds Alice Smith)
export function filterUsers(users: AdminUser[], search: string): AdminUser[] {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return users
  return users.filter((user) => {
    const text = `${user.firstname} ${user.lastname} ${user.email}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

// by last name, then first name (a NEW array: never sort the cached list itself)
export function sortUsers(users: AdminUser[]): AdminUser[] {
  return [...users].sort(
    (a, b) => a.lastname.localeCompare(b.lastname) || a.firstname.localeCompare(b.firstname),
  )
}
