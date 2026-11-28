import {
    ClassMemberProblemCode,
    ClassNotFoundError,
    InvalidClassMembersError,
    InvalidClassNameError,
    type ClassMemberProblem,
} from "./class-error";
import {
    findClassById,
    findAllClasses,
    saveNewClass,
    editClassInDb,
} from "./class-repository";
import type { Pool } from "mysql2/promise";
import type { ClassRoom, ClassRoomAndMembers } from "./class-types";
import { findAllUsersByIds } from "../users/user-repository";
import { Role, type UserWithActiveFlag } from "../users/user-types";
import {
    addMembersToClass,
    findUsersByClassId,
    removeMembersFromClass,
    findClassIdsByUserIds,
} from "./class-member-repository";

function normalizeClassName(className: string): string {
    const name = className.trim().replace(/\s+/g, " ");
    if (name.length === 0 || name.length > 255)
        throw new InvalidClassNameError();
    return name;
}

async function checkClassExist(pool: Pool, classId: number): Promise<void> {
    const classroom = await findClassById(pool, classId);
    if (!classroom) throw new ClassNotFoundError(classId);
}

export async function getClasses(pool: Pool): Promise<ClassRoom[]> {
    const classrooms = await findAllClasses(pool);
    return classrooms;
}

export async function getClassWithMembers(
    pool: Pool,
    classId: number,
): Promise<ClassRoomAndMembers> {
    const classroom = await findClassById(pool, classId);
    if (!classroom) throw new ClassNotFoundError(classId);
    const students = await findUsersByClassId(pool, classId);
    return { ...classroom, students };
}

export async function createClass(
    pool: Pool,
    rawClassName: string,
): Promise<ClassRoom> {
    const newClassName = normalizeClassName(rawClassName);

    const newClass = { name: newClassName };

    const id = await saveNewClass(pool, newClass);

    return { id, name: newClass.name };
}

export async function editClass(
    pool: Pool,
    classRoom: ClassRoom,
): Promise<ClassRoom> {
    const newClassName = normalizeClassName(classRoom.name);

    const result = await editClassInDb(pool, {
        id: classRoom.id,
        name: newClassName,
    });
    return { id: classRoom.id, name: newClassName };
}

function findProblem(
    user: UserWithActiveFlag | undefined,
    currentClassId: number | undefined,
    targetClassId: number,
): ClassMemberProblemCode | null {
    if (!user) return ClassMemberProblemCode.NotFound;
    if (user.role !== Role.Student) return ClassMemberProblemCode.NotAStudent;
    if (user.isActive === false) return ClassMemberProblemCode.Archived;
    if (currentClassId && currentClassId !== targetClassId)
        return ClassMemberProblemCode.AlreadyInAnotherClass;
    return null;
}

export async function addStudentsToClass(
    pool: Pool,
    classId: number,
    userIds: number[],
): Promise<void> {
    const uniqueIds = new Set(userIds);
    if (uniqueIds.size === 0) return;

    await checkClassExist(pool, classId);

    const users = await findAllUsersByIds(pool, uniqueIds);
    const memberships = await findClassIdsByUserIds(pool, uniqueIds);

    const usersByid = new Map(users.map((user) => [user.id, user]));
    const usersProblems: ClassMemberProblem[] = [];

    for (const id of uniqueIds) {
        const reason = findProblem(
            usersByid.get(id),
            memberships.get(id),
            classId,
        ); // undefined when the user is missing
        if (reason) usersProblems.push({ userId: id, reason });
    }

    if (usersProblems.length > 0) {
        throw new InvalidClassMembersError(usersProblems);
    }

    const toInsert = new Set(
        Array.from(uniqueIds).filter((id) => memberships.get(id) !== classId),
    );

    await addMembersToClass(pool, classId, toInsert);
}

export async function removeStudentsFromClass(
    pool: Pool,
    classId: number,
    userIds: number[],
): Promise<void> {
    const uniqueIds = new Set(userIds);
    if (uniqueIds.size === 0) return;

    await checkClassExist(pool, classId);

    await removeMembersFromClass(pool, classId, uniqueIds);
}
