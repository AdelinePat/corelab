// Shapes of the admin API answers. Generated from the server (api.ts) when the
// route documents its answer correctly.
import type { components } from './api'

// GET /api/users answers a list of users. The route is documented as "204"
// on the server (to fix), so the generated route type is wrong: we use the
// "User" schema of the document instead, which is right.
export type AdminUser = components['schemas']['User']

// one problem found in an imported CSV file (422 details): the line and what is wrong
export type ImportProblem = { line: number; message: string }

// GET /api/classes, POST /api/classes, PUT /api/classes/:classId
export type ClassRoom = components['schemas']['ClassRoom']

// GET /api/classes/:classId → the class and its students (isActive false = archived account)
export type ClassWithMembers = components['schemas']['ClassRoomAndMembers']
export type ClassMember = ClassWithMembers['students'][number]
