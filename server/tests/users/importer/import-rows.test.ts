import { describe, it, expect } from "vitest";
import { buildUser } from "../../../src/users/importer/import-rows";
import { Role } from "../../../src/users/user-types";
import type { ColumnsIndex } from "../../../src/users/importer/import-columns";

const DATE_OF_BIRTH = new Date(2000, 0, 1);

describe("buildUser", () => {
    const columns: ColumnsIndex = {
        lastname: 0,
        firstname: 1,
        email: 2,
        dateOfBirth: 3,
        role: 4,
    };

    const VALID_USER = ["Doe", "John", "j@d.com", "2000-01-01"];
    const VALID_USER_AND_ROLE = [...VALID_USER, "admin"];

    it("should build a user when the row is complete", () => {
        expect(buildUser(VALID_USER_AND_ROLE, columns)).toEqual({
            lastname: "Doe",
            firstname: "John",
            email: "j@d.com",
            dateOfBirth: new Date(2000, 0, 1),
            role: Role.Admin,
        });
    });

    it("should read cells by column position when the columns are reordered", () => {
        const reordered: ColumnsIndex = {
            email: 0,
            firstname: 1,
            lastname: 2,
            dateOfBirth: 3,
        };
        const cells = [...VALID_USER];
        const reorderedCells = [cells[2], cells[1], cells[0], cells[3]]; // lastname 0, firstname 1, email 2, dob 3, role 4
        expect(buildUser(reorderedCells, reordered)).toEqual({
            lastname: "Doe",
            firstname: "John",
            email: "j@d.com",
            dateOfBirth: DATE_OF_BIRTH,
            role: Role.Student,
        });
    });

    it("should trim every cell when cells have surrounding spaces", () => {
        expect(
            buildUser(
                ["  Doe ", " John", "j@d.com  ", " 2000-01-01   ", " admin "],
                columns,
            ),
        ).toEqual({
            lastname: "Doe",
            firstname: "John",
            email: "j@d.com",
            dateOfBirth: DATE_OF_BIRTH,
            role: Role.Admin,
        });
    });

    it("should use empty strings when the row is shorter than the columns", () => {
        expect(buildUser(["Doe"], columns)).toEqual({
            lastname: "Doe",
            firstname: "",
            email: "",
            role: Role.Student,
        });
    });

    it.each([
        {
            name: "no role column",
            row: [...VALID_USER],
            cols: { lastname: 0, firstname: 1, email: 2, dateOfBirth: 3 },
        },
        {
            name: "empty role cell",
            row: [...VALID_USER, ""],
            cols: columns,
        },
        {
            name: "blank role cell",
            row: [...VALID_USER, "   "],
            cols: columns,
        },
        { name: "short row", row: ["Doe", "John", "j@d.com"], cols: columns },
    ])("should default to student when $name", ({ row, cols }) => {
        expect(buildUser(row, cols).role).toBe(Role.Student);
    });

    it("should keep the role as written when it is unknown, so validation can reject it", () => {
        expect(buildUser([...VALID_USER, "moderator"], columns).role).toBe(
            "moderator",
        );
    });
});
