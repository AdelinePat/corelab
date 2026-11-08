import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import type { ClassRoom } from "./class-types";
import { ClassNotFoundError, ClassMembersConflictError } from "./class-error";
import { hasNoReference, isDuplicateEntry } from "../databases/mysql-error-helper";
import { toClass } from "./class-mapper";
import { UsersDoesNotExistError } from "../users/user-error";
import type { UserWithActiveFlag } from "../users/user-types";
import { toUserWithActiveFlag } from "../users/user-mapper";

export async function findClassById(
    db: Queryable,
    classId: number,
): Promise<ClassRoom | null> {
    const sql = "SELECT id, name FROM classes WHERE id = ?";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [classId]);

    return rows.length > 0 ? toClass(rows[0]) : null;
}

export async function addMembersToClass(
    db: Queryable,
    classId: number,
    userIds: Set<number>,
): Promise<void> {
    if (userIds.size === 0) return;

    const placeHolders = Array.from(userIds)
        .map(() => "(?, ?)")
        .join(", ");

    const sql = `INSERT INTO class_members (class_id, user_id) VALUES ${placeHolders}`;
    const params: number[] = [];
    for (const userId of userIds) {
        params.push(classId, userId);
    }
    try {
        await db.execute<ResultSetHeader>(sql, params);
    } catch (error) {
         if (hasNoReference(error)) {
        if (error.message.includes("fk_class_members_class"))
            throw new ClassNotFoundError(classId);
        else throw new UsersDoesNotExistError(userIds);
    }
    if (isDuplicateEntry(error))
        throw new ClassMembersConflictError(classId, userIds);
    throw error;
    }
}

export async function removeMembersFromClass(
    db: Queryable,
    classId: number,
    userIds: Set<number>,
): Promise<void> {
    if (userIds.size === 0) return;
    const idsList = Array.from(userIds);
    const placeholders = idsList.map(() => "?").join(", ");
    const sql = `DELETE FROM class_members WHERE class_id = ? AND user_id IN (${placeholders})`;

    await db.execute<ResultSetHeader>(sql, [classId, ...idsList]);
}

export async function findUsersByClassId(
    db: Queryable,
    classId: number,
): Promise<UserWithActiveFlag[]> {
    const sql = `SELECT
                    u.id,
                    u.firstname,
                    u.lastname,
                    u.email,
                    \`role\`,
                    deleted_at
                FROM users u
                INNER JOIN class_members cm
                    ON cm.user_id = u.id
                WHERE cm.class_id = ?
                ORDER BY u.lastname, u.firstname, u.id `;
    const [rows] = await db.execute<RowDataPacket[]>(sql, [classId]);
    return rows.map(toUserWithActiveFlag);
}

// TODO : test this method
export async function findClassIdByUserId(
    db: Queryable,
    userId: number,
): Promise<number | null> {
    const sql = "SELECT class_id FROM class_members WHERE user_id = ?";
    const [rows] = await db.execute<RowDataPacket[]>(sql, [userId]);

    return rows.length > 0 ? rows[0].class_id : null;
}

// TODO : test this method
export async function findClassIdsByUserIds(
    db: Queryable,
    userIds: Set<number>,
): Promise<Map<number, number>> {
    if (userIds.size === 0) return new Map();
    const idsList = Array.from(userIds);
    const placeholder = idsList.map(() => "?").join(", ");
    const sql = `SELECT user_id, class_id FROM class_members WHERE user_id IN (${placeholder})`;
    const [rows] = await db.execute<RowDataPacket[]>(sql, idsList);

    return new Map(rows.map((row) => [row.user_id, row.class_id]));
}
