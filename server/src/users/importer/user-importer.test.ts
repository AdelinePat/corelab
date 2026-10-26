import { describe, it, expect } from "vitest";
import { parseUsers } from "./user-importer";
import { Role } from "../user-types";

describe("parseUsers", () => {
    const header = ["lastname", "firstname", "email"];
    const goodRow = ["Doe", "John", "john.doe@mail.com"];
    const blankLastname = ["", "Jean", "jean.doe@mail.com"];
    const validRows: string[][] = [
        goodRow,
        ["Doe", "Jean", "jean.doe@mail.com"],
    ];

    it("should return all users in file order when the file is valid", () => {
        expect(parseUsers([header, ...validRows])).toEqual({
            ok: true,
            items: [
                {
                    lastname: "Doe",
                    firstname: "John",
                    email: "john.doe@mail.com",
                    role: Role.Student,
                },
                {
                    lastname: "Doe",
                    firstname: "Jean",
                    email: "jean.doe@mail.com",
                    role: Role.Student,
                },
            ],
        });
    });

    it("should read cells by header names when the columns are reordered", () => {
        expect(
            parseUsers([["firstname", "lastname", "email"], ...validRows]),
        ).toEqual({
            ok: true,
            items: [
                {
                    firstname: "Doe",
                    lastname: "John",
                    email: "john.doe@mail.com",
                    role: Role.Student,
                },
                {
                    firstname: "Doe",
                    lastname: "Jean",
                    email: "jean.doe@mail.com",
                    role: Role.Student,
                },
            ],
        });
    });

    it("should return a 'file is empty' error when there are no rows", () => {
        expect(parseUsers([])).toEqual({
            ok: false,
            errors: [{ line: 1, message: "file is empty" }],
        });
    });

    it("should return only the header errors when the header is invalid²", () => {
        const rows = [
            ["lastname", "email"], // firstname is missing
            ["", "not-an-email"], // would produce errors if it were read
        ];

        expect(parseUsers(rows)).toEqual({
            ok: false,
            errors: [{ line: 1, message: "missing column: firstname" }],
        });
    });

    it("should report line 2 when the first data row is invalid", () => {
        expect(parseUsers([header, blankLastname, goodRow])).toEqual({
            ok: false,
            errors: [{ line: 2, message: "lastname is required" }],
        });
    });

    it("should report line 3 when the second data row is invalid", () => {
        expect(parseUsers([header, goodRow, blankLastname])).toEqual({
            ok: false,
            errors: [{ line: 3, message: "lastname is required" }],
        });
    });

    it("should collect the errors of every row when several rows are invalid", () => {
        const badRow = [...blankLastname];
        badRow[2] = "email@email.com";
        expect(parseUsers([header, blankLastname, badRow])).toEqual({
            ok: false,
            errors: [
                { line: 2, message: "lastname is required" },
                { line: 3, message: "lastname is required" },
            ],
        });
    });

    it("should report one error per problem, on the same line, when a row has several problems", () => {
        const badRow = ["", "", "not-an-email"];

        expect(parseUsers([header, goodRow, badRow])).toEqual({
            ok: false,
            errors: [
                { line: 3, message: "lastname is required" },
                { line: 3, message: "firstname is required" },
                { line: 3, message: "invalid email" },
            ],
        });
    });

    it("should return a 'no users in file' error when the file only contains a header", () => {
        expect(parseUsers([header])).toEqual({
            ok: false,
            errors: [{ line: 1, message: "no users in file" }],
        });
    });

    it("should report the second occurrence's line when the same email appears twice", () => {
        const email = "john.doe@mail.com";
        const row = ["Doe", "John", email];

        expect(parseUsers([header, row, row])).toEqual({
            ok: false,
            errors: [{ line: 3, message: `email duplicated: ${email}` }],
        });
    });

    it("should detect a duplicate email when only the case differs", () => {
        const email = "JOHN.doe@mail.com";
        const row = ["Doe", "John", email];
        const secondRow = [...goodRow];
        secondRow[2] = email;

        expect(parseUsers([header, row, row])).toEqual({
            ok: false,
            errors: [{ line: 3, message: `email duplicated: ${email}` }],
        });
    });
});
