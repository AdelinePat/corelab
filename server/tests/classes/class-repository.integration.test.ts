import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import type { NewClassRoom } from "../../src/classes/class-types";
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
import {
    saveNewClass,
    findClassById,
    findAllClasses,
} from "../../src/classes/class-repository";
import { ClassAlreadyExistsError } from "../../src/classes/class-error";
import { loadSeedIds, withoutSeed } from "../helpers/seed";

let seedIds: Set<number>;

let pool: Pool;
let connection: PoolConnection;
const INEXISTANT_ID = 999_999_999;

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
    seedIds = await loadSeedIds(connection, "classes");
});

afterEach(async () => {
    await connection.rollback(); // undo everything the test did
    connection.release(); // give the connection back to the pool
});

function buildNewClass(): NewClassRoom {
    return {
        name: "Some random class",
    };
}

describe("saveNewClass", () => {
    it("should insert the class when the new class name is valid", async () => {
        // Arrange
        const newClass = buildNewClass();

        // Act
        const id = await saveNewClass(connection, newClass);

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT id, name FROM classes WHERE id = ?",
            [id],
        );

        const result = {
            id: rows[0].id,
            name: rows[0].name,
        };

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].name).toBe(newClass.name);
    });

    it("should throw ClassAlreadyExistsError when a class with the same name already exists", async () => {
        // Arrange
        const newClass = buildNewClass();
        await saveNewClass(connection, newClass); // first insertion

        // Act & assert
        await expect(saveNewClass(connection, newClass)).rejects.toBeInstanceOf(
            ClassAlreadyExistsError,
        );
    });

    it("should throw ClassAlreadyExistsError when a class with the same name with different case", async () => {
        // Arrange
        await saveNewClass(connection, { name: "A class Name" }); // first insertion

        // Act & assert
        await expect(
            saveNewClass(connection, { name: "a class NAME" }),
        ).rejects.toBeInstanceOf(ClassAlreadyExistsError);
    });
});

describe("findClassById", () => {
    it("should return the class when the id exists", async () => {
        // Arrange
        const newClass = buildNewClass();
        const id = await saveNewClass(connection, newClass);

        // Act
        const classroom = await findClassById(connection, id);

        // Assert
        expect(classroom).not.toBeNull();
        expect(classroom).toEqual({
            id,
            name: newClass.name,
        });
    });

    it("should return null when the id is unknown", async () => {
        // Act
        const classroom = await findClassById(pool, INEXISTANT_ID);

        // Assert
        expect(classroom).toBeNull();
    });
});

describe("findAllClasses", () => {
    it("should return all the classes", async () => {
        // Arrange
        const newClass = buildNewClass();
        const newClass2 = { name: "another class name" };
        const id = await saveNewClass(connection, newClass);
        const id2 = await saveNewClass(connection, newClass2);

        // Act
        const classrooms = withoutSeed(
            await findAllClasses(connection),
            seedIds,
        );

        // Assert
        expect(classrooms).not.toBeNull();
        expect(classrooms).toEqual([
            {
                id,
                name: newClass.name,
            },
            {
                id: id2,
                name: newClass2.name,
            },
        ]);
    });

    it("should return empty array when no class saved in db", async () => {
        // Act
        const classrooms = withoutSeed(
            await findAllClasses(connection),
            seedIds,
        );

        // Assert
        expect(classrooms).toEqual([]);
    });
});
