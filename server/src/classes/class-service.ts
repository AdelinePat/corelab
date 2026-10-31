import {
    ClassMemberProblemCode,
    ClassNotFoundError,
    InvalidClassMembersError,
    InvalidClassNameError,
    type ClassMemberProblem,
} from "./class-error";
import { findClassById, saveNewClass } from "./class-repository";
import type { Pool } from "mysql2/promise";
import type { ClassRoom } from "./class-types";
import { findAllUsersByIds } from "../users/user-repository";
import { Role, type UserWithActiveFlag } from "../users/user-types";
import { addMembersToClass } from "./class-member-repository";

export async function createClass(
    pool: Pool,
    rawClassName: string,
): Promise<ClassRoom> {
    const className = rawClassName.trim();
    const newClass = { name: className.replace(/\s+/g, " ") };

    if (newClass.name.length === 0 || newClass.name.length > 255)
        throw new InvalidClassNameError();

    const id = await saveNewClass(pool, newClass);

    return { id, name: newClass.name };
}

function findProblem(
    user: UserWithActiveFlag | undefined,
): ClassMemberProblemCode | null {
    if (!user) return ClassMemberProblemCode.NotFound;
    if (user.role !== Role.Student) return ClassMemberProblemCode.NotAStudent;
    if (user.isActive === false) return ClassMemberProblemCode.Archived;
    return null;
}

export async function addStudentsToClass(
    pool: Pool,
    classId: number,
    userIds: number[],
): Promise<void> {
    const uniqueIds = new Set(userIds);
    if (uniqueIds.size === 0) return;

    const classIdFromDb = await findClassById(pool, classId);
    if (!classIdFromDb) throw new ClassNotFoundError(classId);

    const users = await findAllUsersByIds(pool, uniqueIds);
    const usersByid = new Map(users.map((user) => [user.id, user]));
    const usersProblems: ClassMemberProblem[] = [];

    for (const id of uniqueIds) {
        const reason = findProblem(usersByid.get(id)); // undefined when the user is missing
        if (reason) usersProblems.push({ userId: id, reason });
    }

    if (usersProblems.length > 0) {
        throw new InvalidClassMembersError(usersProblems);
    }

    await addMembersToClass(pool, classId, uniqueIds);
}
