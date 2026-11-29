import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    beforeEach,
    afterEach,
} from "vitest";
import { createMysqlPool } from "../../src/databases/mysql-connection";
import { readMysqlConfig } from "../../src/databases/mysql-config";
import { ClassNotFoundError, ClassMembersConflictError } from "../../src/classes/class-error";
import { saveNewClass } from "../../src/classes/class-repository";
import { createUser } from "../../src/users/user-repository";
import { Role } from "../../src/users/user-types";
import { UsersDoesNotExistError } from "../../src/users/user-error";
import { randomUUID } from "crypto";
import {
    addMembersToClass,
    findClassIdByUserId,
    findClassIdsByUserIds,
    findUsersByClassId,
    removeMembersFromClass,
} from "../../src/classes/class-member-repository";

let pool: Pool;
let connection: PoolConnection;

beforeAll(() => {
    const result = readMysqlConfig(process.env);
    if (!result.ok) {
        throw new Error(
            `Cannot run integration tests: ${result.missing.join(", ")}`,
        );
    }
    pool = createMysqlPool(result.config);
});

afterAll(async () => {
    await pool.end(); // otherwise vitest hangs on open connections
});

beforeEach(async () => {
    connection = await pool.getConnection();
    await connection.beginTransaction();
});

afterEach(async () => {
    await connection.rollback(); // undo everything the test did
    connection.release(); // give the connection back to the pool
});

const INEXISTANT_ID = 999_999_999;

function buildNewUser() {
    return {
        lastname: "Doe",
        firstname: "John",
        email: `john.doe${randomUUID()}@example.com`,
        role: Role.Student,
        passwordHash: "hashedpassword",
    };
}

describe("addMembersToClass", () => {
    it("should add members to a class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });
        const userId1 = await createUser(connection, buildNewUser());
        const userId2 = await createUser(connection, buildNewUser());
        const userId3 = await createUser(connection, buildNewUser());

        const userIds = new Set([userId1, userId2, userId3]);

        // Act
        await addMembersToClass(connection, classId, userIds);

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, user_id FROM class_members WHERE class_id = ?",
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(3);
        expect(rows[0].user_id).toBe(userId1);
        expect(rows[1].user_id).toBe(userId2);
        expect(rows[2].user_id).toBe(userId3);
    });

    it("should throw UsersDoesNotExistError when adding non existant member to a class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });

        // Act & Assert
        await expect(
            addMembersToClass(connection, classId, new Set([INEXISTANT_ID])),
        ).rejects.toBeInstanceOf(UsersDoesNotExistError);
    });

    it("should throw ClassNotFoundError when adding members to a non-existent class", async () => {
        // Arrange
        const userId1 = await createUser(connection, buildNewUser());
        const userId2 = await createUser(connection, buildNewUser());
        const userId3 = await createUser(connection, buildNewUser());

        const userIds = new Set([userId1, userId2, userId3]);

        // Act & Assert
        await expect(
            addMembersToClass(connection, INEXISTANT_ID, userIds),
        ).rejects.toBeInstanceOf(ClassNotFoundError);
    });

    it("should throw ClassMembersConflictError when a user is already in the class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });
        const userId1 = await createUser(connection, buildNewUser());
        const userId2 = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classId, new Set([userId1]));

        // Act & Assert
        await expect(
            addMembersToClass(connection, classId, new Set([userId1, userId2])),
        ).rejects.toBeInstanceOf(ClassMembersConflictError);

        // the whole statement is rejected: userId2 was not inserted either
        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT user_id FROM class_members WHERE class_id = ?",
            [classId],
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].user_id).toBe(userId1);
    });

    it("should throw ClassMembersConflictError when a user is already in another class", async () => {
        // Arrange
        const classA = await saveNewClass(connection, { name: "Class A" });
        const classB = await saveNewClass(connection, { name: "Class B" });
        const userId1 = await createUser(connection, buildNewUser());
        const userId2 = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classA, new Set([userId1]));

        // Act & Assert
        await expect(
            addMembersToClass(connection, classB, new Set([userId1, userId2])),
        ).rejects.toBeInstanceOf(ClassMembersConflictError);

        // Class B stays empty, user1 is still in class A
        const [rowsB] = await connection.execute<RowDataPacket[]>(
            "SELECT user_id FROM class_members WHERE class_id = ?",
            [classB],
        );
        const [rowsA] = await connection.execute<RowDataPacket[]>(
            "SELECT user_id FROM class_members WHERE class_id = ?",
            [classA],
        );
        expect(rowsB).toHaveLength(0);
        expect(rowsA).toHaveLength(1);
    });
});

describe("findUsersByClassId", () => {
    async function createClassWithName(name: string) {
        return saveNewClass(connection, { name });
    }

    it("should return the members of the class with their role and isActive flag", async () => {
        // Arrange
        const classId = await createClassWithName("Class A");
        const record = buildNewUser();
        const userId = await createUser(connection, record);
        await addMembersToClass(connection, classId, new Set([userId]));

        // Act
        const members = await findUsersByClassId(connection, classId);

        // Assert
        expect(members).toEqual([
            {
                id: userId,
                lastname: record.lastname,
                firstname: record.firstname,
                email: record.email,
                role: record.role,
                isActive: true,
            },
        ]);
    });

    it("should return an archived member with isActive false", async () => {
        // Arrange
        const classId = await createClassWithName("Class A");
        const userId = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classId, new Set([userId]));
        await connection.execute(
            "UPDATE users SET deleted_at = NOW() WHERE id = ?",
            [userId],
        );

        // Act
        const members = await findUsersByClassId(connection, classId);

        // Assert
        expect(members).toHaveLength(1);
        expect(members[0].id).toBe(userId);
        expect(members[0].isActive).toBe(false);
    });

    it("should only return the members of the requested class", async () => {
        // Arrange
        const classA = await createClassWithName("Class A");
        const classB = await createClassWithName("Class B");
        const user1 = await createUser(connection, buildNewUser());
        const user2 = await createUser(connection, buildNewUser());
        const user3 = await createUser(connection, buildNewUser());
        const user4 = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classA, new Set([user1, user2]));
        await addMembersToClass(connection, classB, new Set([user3, user4]));

        // Act
        const membersA = await findUsersByClassId(connection, classA);
        const membersB = await findUsersByClassId(connection, classB);

        // Assert
        expect(membersA.map((u) => u.id).sort((a, b) => a - b)).toEqual([
            user1,
            user2,
        ]);
        expect(membersB.map((u) => u.id).sort((a, b) => a - b)).toEqual([
            user3,
            user4,
        ]);
    });

    it("should return members ordered by lastname then firstname", async () => {
        // Arrange
        const classId = await createClassWithName("Class A");
        const zed = await createUser(connection, {
            ...buildNewUser(),
            lastname: "Zed",
            firstname: "Anna",
        });
        const bobAdams = await createUser(connection, {
            ...buildNewUser(),
            lastname: "Adams",
            firstname: "Bob",
        });
        const annAdams = await createUser(connection, {
            ...buildNewUser(),
            lastname: "Adams",
            firstname: "Ann",
        });
        await addMembersToClass(
            connection,
            classId,
            new Set([zed, bobAdams, annAdams]),
        );

        // Act
        const members = await findUsersByClassId(connection, classId);

        // Assert
        expect(members.map((u) => u.id)).toEqual([annAdams, bobAdams, zed]);
    });

    it("should return an empty array when the class has no members", async () => {
        // Arrange
        const classId = await createClassWithName("Empty class");

        // Act
        const members = await findUsersByClassId(connection, classId);

        // Assert
        expect(members).toEqual([]);
    });
});

describe("removeMembersFromClass", () => {
    it("should remove the given members and keep the others from the class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });
        const userId1 = await createUser(connection, buildNewUser());
        const userId2 = await createUser(connection, buildNewUser());
        const userId3 = await createUser(connection, buildNewUser());
        const userIds = new Set([userId1, userId2, userId3]);
        await addMembersToClass(connection, classId, userIds);

        // Act
        await removeMembersFromClass(
            connection,
            classId,
            new Set([userId1, userId2]),
        );

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, user_id FROM class_members WHERE class_id = ?",
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].user_id).toBe(userId3);
    });

    it("should not remove the users from other classes", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });
        const classId2 = await saveNewClass(connection, {
            name: "Some random class2",
        });
        const userId1 = await createUser(connection, buildNewUser());
        const userId2 = await createUser(connection, buildNewUser());
        const userId3 = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classId, new Set([userId1]));
        await addMembersToClass(
            connection,
            classId2,
            new Set([userId2, userId3]),
        );

        // Act
        await removeMembersFromClass(connection, classId, new Set([userId1]));
        const [rowsClass1] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, user_id FROM class_members WHERE class_id = ?",
            [classId],
        );
        const [rowsClass2] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, user_id FROM class_members WHERE class_id = ?",
            [classId2],
        );

        // Assert
        expect(rowsClass1).toHaveLength(0);
        expect(rowsClass2).toHaveLength(2);
    });

    it("should do nothing when a user is not in the class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });
        const userId1 = await createUser(connection, buildNewUser());
        const userId2 = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classId, new Set([userId1]));

        // Act
        await removeMembersFromClass(connection, classId, new Set([userId2]));

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, user_id FROM class_members WHERE class_id = ?",
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].user_id).toBe(userId1);
    });

    it("should do nothing when the list of user ids is empty", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });
        const userId1 = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classId, new Set([userId1]));

        // Act
        await removeMembersFromClass(connection, classId, new Set([]));

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, user_id FROM class_members WHERE class_id = ?",
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].user_id).toBe(userId1);
    });
});

describe("findClassIdByUserId", () => {
    it("should return the class id when the user is a member of a class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, { name: "Class A" });
        const userId = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classId, new Set([userId]));

        // Act
        const result = await findClassIdByUserId(connection, userId);

        // Assert
        expect(result).toBe(classId);
    });

    it("should return null when the user has no class", async () => {
        // Arrange
        const userId = await createUser(connection, buildNewUser());

        // Act
        const result = await findClassIdByUserId(connection, userId);

        // Assert
        expect(result).toBeNull();
    });

    it("should return null when the user id is unknown", async () => {
        // Act
        const result = await findClassIdByUserId(connection, INEXISTANT_ID);

        // Assert
        expect(result).toBeNull();
    });
});

describe("findClassIdsByUserIds", () => {
    it("should map each user to the class they belong to", async () => {
        // Arrange
        const classA = await saveNewClass(connection, { name: "Class A" });
        const classB = await saveNewClass(connection, { name: "Class B" });
        const user1 = await createUser(connection, buildNewUser());
        const user2 = await createUser(connection, buildNewUser());
        const user3 = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classA, new Set([user1, user2]));
        await addMembersToClass(connection, classB, new Set([user3]));

        // Act
        const result = await findClassIdsByUserIds(
            connection,
            new Set([user1, user2, user3]),
        );

        // Assert
        expect(result).toEqual(
            new Map([
                [user1, classA],
                [user2, classA],
                [user3, classB],
            ]),
        );
    });

    it("should leave out the users that have no class", async () => {
        // Arrange
        const classA = await saveNewClass(connection, { name: "Class A" });
        const member = await createUser(connection, buildNewUser());
        const loner = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classA, new Set([member]));

        // Act
        const result = await findClassIdsByUserIds(
            connection,
            new Set([member, loner]),
        );

        // Assert
        expect(result).toEqual(new Map([[member, classA]]));
        expect(result.has(loner)).toBe(false);
    });

    it("should not return users that were not requested", async () => {
        // Arrange
        const classA = await saveNewClass(connection, { name: "Class A" });
        const user1 = await createUser(connection, buildNewUser());
        const user2 = await createUser(connection, buildNewUser());
        await addMembersToClass(connection, classA, new Set([user1, user2]));

        // Act
        const result = await findClassIdsByUserIds(
            connection,
            new Set([user1]),
        );

        // Assert
        expect(result).toEqual(new Map([[user1, classA]]));
    });

    it("should return an empty map when the user ids are unknown", async () => {
        // Act
        const result = await findClassIdsByUserIds(
            connection,
            new Set([INEXISTANT_ID]),
        );

        // Assert
        expect(result).toEqual(new Map());
    });

    it("should return an empty map when the set is empty", async () => {
        // Act
        const result = await findClassIdsByUserIds(connection, new Set());

        // Assert
        expect(result).toEqual(new Map());
    });
});
