import { describe, it, expect, beforeEach } from "vitest";
import {
    addStudentsToClass,
    createClass,
    getClasses,
    getClassWithMembers,
    removeStudentsFromClass,
    editClass,
} from "../../src/classes/class-service";
import type { Pool } from "mysql2/promise";
import { vi } from "vitest";
import {
    findClassById,
    saveNewClass,
    findAllClasses,
    editClassInDb,
} from "../../src/classes/class-repository";
import {
    InvalidClassNameError,
    ClassAlreadyExistsError,
    ClassNotFoundError,
    ClassMemberProblemCode,
} from "../../src/classes/class-error";
import { findAllUsersByIds } from "../../src/users/user-repository";
import { Role, type UserWithActiveFlag } from "../../src/users/user-types";
import { randomUUID } from "crypto";
import {
    addMembersToClass,
    findClassIdsByUserIds,
    findUsersByClassId,
    removeMembersFromClass,
} from "../../src/classes/class-member-repository";
import type { ClassRoom } from "../../src/classes/class-types";

const pool = {} as Pool;

vi.mock("../../src/classes/class-repository", () => ({
    saveNewClass: vi.fn(),
    findClassById: vi.fn(),
    findAllClasses: vi.fn(),
    editClassInDb: vi.fn(),
}));

vi.mock("../../src/users/user-repository", () => ({
    findAllUsersByIds: vi.fn(),
}));

vi.mock("../../src/classes/class-member-repository", () => ({
    addMembersToClass: vi.fn(),
    findUsersByClassId: vi.fn(),
    removeMembersFromClass: vi.fn(),
    findClassIdsByUserIds: vi.fn(),
}));

beforeEach(() => {
    vi.clearAllMocks();
});

function buildUserWithActiveFlag(
    id: number,
    role = Role.Student,
    isActive = true,
): UserWithActiveFlag {
    return {
        id,
        lastname: "Doe",
        firstname: "Jane",
        email: `test-${randomUUID()}@example.com`,
        role,
        isActive,
    };
}

describe("createClass", () => {
    it("should trim and collapse whitespaces", async () => {
        // Arrange
        const name = "name   with\t whitespaces  ";
        vi.mocked(saveNewClass).mockResolvedValue(1);

        // Act
        const classroom = await createClass(pool, name);

        // Assert
        expect(saveNewClass).toHaveBeenCalledWith(pool, {
            name: "name with whitespaces",
        });
        expect(classroom).toEqual({ id: 1, name: "name with whitespaces" });
    });

    it.each(["", "   "])(
        "should throw InvalidClassNameError when classname is empty or whitespace only, value: %s",
        async (name) => {
            // Act & Assert
            await expect(createClass(pool, name)).rejects.toBeInstanceOf(
                InvalidClassNameError,
            );
            expect(saveNewClass).not.toHaveBeenCalled();
        },
    );

    it("should throw InvalidClassNameError when classname is over 255 characters", async () => {
        // Arrange
        const name = "a".repeat(256);
        // Act & Assert
        await expect(createClass(pool, name)).rejects.toBeInstanceOf(
            InvalidClassNameError,
        );
        expect(saveNewClass).not.toHaveBeenCalled();
    });

    it("should accept a classname of 255 characters", async () => {
        // Arrange
        const name = "a".repeat(255);
        vi.mocked(saveNewClass).mockResolvedValue(1);

        // Act
        const classroom = await createClass(pool, name);

        // Assert
        expect(saveNewClass).toHaveBeenCalledWith(pool, {
            name,
        });
        expect(classroom).toEqual({ id: 1, name });
    });

    it("should propagate ClassAlreadyExistsError when the class already exists", async () => {
        // Arrange
        const name = "random classname";
        vi.mocked(saveNewClass).mockRejectedValue(
            new ClassAlreadyExistsError(name),
        );
        // Act & Assert
        await expect(createClass(pool, name)).rejects.toBeInstanceOf(
            ClassAlreadyExistsError,
        );
        expect(saveNewClass).toHaveBeenCalledWith(pool, { name });
    });
});

describe("addStudentsToClass", () => {
    const classId = 1;

    const student1 = buildUserWithActiveFlag(1);
    const student2 = buildUserWithActiveFlag(2);

    beforeEach(() => {
        vi.mocked(findClassById).mockResolvedValue({
            id: classId,
            name: "random class name",
        });
        vi.mocked(findClassIdsByUserIds).mockResolvedValue(new Map());
    });

    it("should add the students to the class when the class exists and every user is an active student", async () => {
        // Arrange
        vi.mocked(findAllUsersByIds).mockResolvedValue([student1, student2]);
        vi.mocked(addMembersToClass).mockResolvedValue();

        // Act
        await addStudentsToClass(pool, classId, [student1.id, student2.id]);

        // Assert
        expect(findClassById).toHaveBeenCalledWith(pool, classId);
        const expectedSet = new Set([student1.id, student2.id]);
        expect(findAllUsersByIds).toHaveBeenCalledWith(pool, expectedSet);
        expect(addMembersToClass).toHaveBeenCalledWith(
            pool,
            classId,
            expectedSet,
        );
    });

    it("should pass each id only once to the repository when the list contains duplicates", async () => {
        // Arrange
        vi.mocked(findAllUsersByIds).mockResolvedValue([student1, student2]);
        vi.mocked(addMembersToClass).mockResolvedValue();

        // Act
        await expect(
            addStudentsToClass(pool, classId, [
                student1.id,
                student2.id,
                student1.id,
            ]),
        ).resolves.not.toThrow();

        // Assert
        expect(findClassById).toHaveBeenCalledWith(pool, classId);
        const expectedSet = new Set([student1.id, student2.id]);
        expect(findAllUsersByIds).toHaveBeenCalledWith(pool, expectedSet);
        expect(addMembersToClass).toHaveBeenCalledWith(
            pool,
            classId,
            expectedSet,
        );
    });

    it("should do nothing when the list of user ids is empty", async () => {
        // Act
        await expect(
            addStudentsToClass(pool, classId, []),
        ).resolves.not.toThrow();

        // Assert
        expect(findClassById).not.toHaveBeenCalled();
        expect(findAllUsersByIds).not.toHaveBeenCalled();
        expect(addMembersToClass).not.toHaveBeenCalled();
    });

    it("should throw ClassNotFoundError when the class does not exist", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue(null);

        // Act
        await expect(
            addStudentsToClass(pool, classId, [student1.id, student2.id]),
        ).rejects.toBeInstanceOf(ClassNotFoundError);

        // Assert
        expect(findClassById).toHaveBeenCalledWith(pool, classId);
        expect(findAllUsersByIds).not.toHaveBeenCalled();
        expect(addMembersToClass).not.toHaveBeenCalled();
    });

    it.each([
        {
            case: "does not exist",
            found: [buildUserWithActiveFlag(1)], // user 2 is absent from the results
            reason: ClassMemberProblemCode.NotFound,
        },
        {
            case: "an admin",
            found: [
                buildUserWithActiveFlag(1),
                buildUserWithActiveFlag(2, Role.Admin),
            ],
            reason: ClassMemberProblemCode.NotAStudent,
        },
        {
            case: "archived",
            found: [
                buildUserWithActiveFlag(1),
                buildUserWithActiveFlag(2, Role.Student, false),
            ],
            reason: ClassMemberProblemCode.Archived,
        },
    ])("should report $reason when user 2 $case", async ({ found, reason }) => {
        // Arrange
        vi.mocked(findAllUsersByIds).mockResolvedValue(found);

        // Act & Assert
        await expect(
            addStudentsToClass(pool, classId, [1, 2]),
        ).rejects.toMatchObject({
            details: { problems: [{ userId: 2, reason }] },
        });
        expect(addMembersToClass).not.toHaveBeenCalled();
        expect(findClassById).toHaveBeenCalledWith(pool, classId);
        expect(findAllUsersByIds).toHaveBeenCalledWith(pool, new Set([1, 2]));
    });

    it("should report only NOT_A_STUDENT when the user is an archived admin", async () => {
        // Arrange
        vi.mocked(findAllUsersByIds).mockResolvedValue([
            buildUserWithActiveFlag(1, Role.Admin, false),
        ]);

        // Act & Assert
        await expect(
            addStudentsToClass(pool, classId, [1]),
        ).rejects.toMatchObject({
            details: {
                problems: [
                    { userId: 1, reason: ClassMemberProblemCode.NotAStudent },
                ],
            },
        });
    });

    it("should report every problem at once, in the order of the given ids", async () => {
        // Arrange
        vi.mocked(findAllUsersByIds).mockResolvedValue([
            buildUserWithActiveFlag(1), // valid
            buildUserWithActiveFlag(3, Role.Admin), // 2 is missing
            buildUserWithActiveFlag(4, Role.Student, false),
        ]);

        // Act & Assert
        await expect(
            addStudentsToClass(pool, classId, [1, 2, 3, 4]),
        ).rejects.toMatchObject({
            details: {
                problems: [
                    { userId: 2, reason: ClassMemberProblemCode.NotFound },
                    { userId: 3, reason: ClassMemberProblemCode.NotAStudent },
                    { userId: 4, reason: ClassMemberProblemCode.Archived },
                ],
            },
        });
    });
});

describe("getClasses", () => {
    const classes: ClassRoom[] = [
        {
            id: 1,
            name: "some random class name",
        },
        {
            id: 2,
            name: "another random class name",
        },
    ];

    beforeEach(() => {
        vi.mocked(findAllClasses).mockResolvedValue(classes);
    });

    it("should get all classes from database", async () => {
        // Act
        const classrooms = await getClasses(pool);

        // Assert
        expect(findAllClasses).toHaveBeenCalledWith(pool); // if the signature change, the test will break
        expect(classrooms).toEqual(classes);
    });
});

describe("getClassWithMembers", () => {
    const classId = 1;
    const classroom = { id: classId, name: "random class name" };

    it("should return the class with its students when the class exists", async () => {
        // Arrange
        const students = [
            buildUserWithActiveFlag(1),
            buildUserWithActiveFlag(2, Role.Student, false),
        ];
        vi.mocked(findClassById).mockResolvedValue(classroom);
        vi.mocked(findUsersByClassId).mockResolvedValue(students);

        // Act
        const result = await getClassWithMembers(pool, classId);

        // Assert
        expect(findUsersByClassId).toHaveBeenCalledWith(pool, classId);
        expect(result).toEqual({ ...classroom, students });
    });

    it("should return an empty student list when the class has no members", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue(classroom);
        vi.mocked(findUsersByClassId).mockResolvedValue([]);

        // Act
        const result = await getClassWithMembers(pool, classId);

        // Assert
        expect(result).toEqual({ ...classroom, students: [] });
    });

    it("should throw ClassNotFoundError when the class does not exist", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue(null);

        // Act & Assert
        await expect(getClassWithMembers(pool, classId)).rejects.toBeInstanceOf(
            ClassNotFoundError,
        );
        expect(findUsersByClassId).not.toHaveBeenCalled();
    });
});

describe("removeStudentsFromClass", () => {
    const classId = 1;
    const classroom = { id: classId, name: "random class name" };

    beforeEach(() => {
        vi.mocked(findClassById).mockResolvedValue(classroom);
    });

    it("should remove the students from the class when the class exists", async () => {
        // Act
        await removeStudentsFromClass(pool, classId, [1, 2, 3]);

        // Assert
        expect(findClassById).toHaveBeenCalledWith(pool, classId);
        expect(removeMembersFromClass).toHaveBeenCalledWith(
            pool,
            classId,
            new Set([1, 2, 3]),
        );
    });

    it("should pass each id only once when the list contains duplicates", async () => {
        // Act
        await removeStudentsFromClass(pool, classId, [1, 2, 1]);

        // Assert
        expect(removeMembersFromClass).toHaveBeenCalledWith(
            pool,
            classId,
            new Set([1, 2]),
        );
    });

    it("should do nothing when the list of user ids is empty", async () => {
        // Act
        await removeStudentsFromClass(pool, classId, []);

        // Assert
        expect(findClassById).not.toHaveBeenCalled();
        expect(removeMembersFromClass).not.toHaveBeenCalled();
    });

    it("should throw ClassNotFoundError when the class does not exist", async () => {
        // Arrange
        vi.mocked(findClassById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            removeStudentsFromClass(pool, classId, [1, 2]),
        ).rejects.toBeInstanceOf(ClassNotFoundError);
        expect(removeMembersFromClass).not.toHaveBeenCalled();
    });
});

describe("editClass", () => {
    const classId = 1;

    it("should trim and collapse whitespaces", async () => {
        // Arrange
        vi.mocked(editClassInDb).mockResolvedValue(true);

        // Act
        const classroom = await editClass(pool, {
            id: classId,
            name: "name   with\t whitespaces  ",
        });

        // Assert
        expect(editClassInDb).toHaveBeenCalledWith(pool, {
            id: classId,
            name: "name with whitespaces",
        });
        expect(classroom).toEqual({
            id: classId,
            name: "name with whitespaces",
        });
    });

    it.each(["", "   "])(
        "should throw InvalidClassNameError when the name is empty or whitespace only, value: %s",
        async (name) => {
            await expect(
                editClass(pool, { id: classId, name }),
            ).rejects.toBeInstanceOf(InvalidClassNameError);
            expect(editClassInDb).not.toHaveBeenCalled();
        },
    );

    it("should throw InvalidClassNameError when the name is over 255 characters", async () => {
        await expect(
            editClass(pool, { id: classId, name: "a".repeat(256) }),
        ).rejects.toBeInstanceOf(InvalidClassNameError);
        expect(editClassInDb).not.toHaveBeenCalled();
    });

    it("should accept a name of 255 characters", async () => {
        // Arrange
        const name = "a".repeat(255);
        vi.mocked(editClassInDb).mockResolvedValue(true);

        // Act
        const classroom = await editClass(pool, { id: classId, name });

        // Assert
        expect(classroom).toEqual({ id: classId, name });
    });

    it("should throw ClassNotFoundError when no class was updated", async () => {
        // Arrange
        vi.mocked(editClassInDb).mockRejectedValue(
            new ClassNotFoundError(classId),
        );

        // Act & Assert
        await expect(
            editClass(pool, { id: classId, name: "Some name" }),
        ).rejects.toBeInstanceOf(ClassNotFoundError);
    });

    it("should propagate ClassAlreadyExistsError when the name is taken", async () => {
        // Arrange
        vi.mocked(editClassInDb).mockRejectedValue(
            new ClassAlreadyExistsError("Some name"),
        );

        // Act & Assert
        await expect(
            editClass(pool, { id: classId, name: "Some name" }),
        ).rejects.toBeInstanceOf(ClassAlreadyExistsError);
    });
});
