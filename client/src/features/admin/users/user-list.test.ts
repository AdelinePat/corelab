import { describe, it, expect } from 'vitest'
import type { AdminUser } from '@/types/admin'
import { filterUsers, sortUsers } from './user-list'

function user(id: number, firstname: string, lastname: string, email: string): AdminUser {
  return { id, firstname, lastname, email, role: 'student' }
}

const USERS = [
  user(1, 'Alice', 'Smith', 'alice.smith@corelab.fr'),
  user(2, 'Bob', 'Martin', 'bob@corelab.fr'),
  user(3, 'Chloé', 'Smith', 'chloe@other.fr'),
]

describe('filterUsers', () => {
  it('should give everybody when the search is empty', () => {
    expect(filterUsers(USERS, '   ')).toHaveLength(3)
  })

  it('should search in the name and the email, any case', () => {
    expect(filterUsers(USERS, 'SMITH').map((u) => u.id)).toEqual([1, 3])
    expect(filterUsers(USERS, 'other.fr').map((u) => u.id)).toEqual([3])
  })

  it('should need every word, in any order', () => {
    expect(filterUsers(USERS, 'smith alice').map((u) => u.id)).toEqual([1])
  })
})

describe('sortUsers', () => {
  it('should sort by last name then first name, without changing the list it gets', () => {
    expect(sortUsers(USERS).map((u) => u.id)).toEqual([2, 1, 3])
    expect(USERS.map((u) => u.id)).toEqual([1, 2, 3])
  })
})
