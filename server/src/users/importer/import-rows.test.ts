import { describe, it, expect } from "vitest";
import { buildUser } from "./import-rows";
import { Role } from "../user-types";
import type { ColumnsIndex } from "./import-columns";

describe("buildUser", () => {
    const columns: ColumnsIndex = {
        lastname: 0,
        firstname: 1,
        email: 2,
        role: 3,
    };

    it("should build a user when the row is complete", () => {
        expect(buildUser(["Doe", "John", "j@d.com", "admin"], columns)).toEqual(
            {
                lastname: "Doe",
                firstname: "John",
                email: "j@d.com",
                role: Role.Admin,
            },
        );
    });

    it("should read cells by column position when the columns are reordered", () => {
        const reordered: ColumnsIndex = { email: 0, firstname: 1, lastname: 2 };
        expect(buildUser(["j@d.com", "John", "Doe"], reordered)).toEqual({
            lastname: "Doe",
            firstname: "John",
            email: "j@d.com",
            role: Role.Student,
        });
    });

    it("should trim every cell when cells have surrounding spaces", () => {
        expect(
            buildUser(["  Doe ", " John", "j@d.com  ", " admin "], columns),
        ).toEqual({
            lastname: "Doe",
            firstname: "John",
            email: "j@d.com",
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
            row: ["Doe", "John", "j@d.com"],
            cols: { lastname: 0, firstname: 1, email: 2 },
        },
        {
            name: "empty role cell",
            row: ["Doe", "John", "j@d.com", ""],
            cols: columns,
        },
        {
            name: "blank role cell",
            row: ["Doe", "John", "j@d.com", "   "],
            cols: columns,
        },
        { name: "short row", row: ["Doe", "John", "j@d.com"], cols: columns },
    ])("should default to student when $name", ({ row, cols }) => {
        expect(buildUser(row, cols).role).toBe(Role.Student);
    });

    it("should keep the role as written when it is unknown, so validation can reject it", () => {
        expect(
            buildUser(["Doe", "John", "j@d.com", "moderator"], columns).role,
        ).toBe("moderator");
    });
});
