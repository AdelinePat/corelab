import { describe, it, expect } from "vitest";
import { parseUsers } from "../../../src/users/importer/user-importer";
import { Role } from "../../../src/users/user-types";

describe("parseUsers", () => {
    const header = ["lastname", "firstname", "email", "dateOfBirth"];
    const dateOfBirth = new Date("2000-01-01T00:00:00Z");
    const expectedValidUser = {
        lastname: "Doe",
        firstname: "John",
        email: "john.doe@mail.com",
        dateOfBirth: dateOfBirth,
        role: Role.Student,
    };

    const secondExpectedUser = {
        ...expectedValidUser,
        firstname: "Jean",
        email: "jean.doe@mail.com",
    };
    const goodRow = [
        expectedValidUser.lastname,
        expectedValidUser.firstname,
        expectedValidUser.email,
        expectedValidUser.dateOfBirth.toISOString().slice(0, 10),
    ];
    const blankLastname = [
        "",
        secondExpectedUser.firstname,
        secondExpectedUser.email,
        secondExpectedUser.dateOfBirth.toISOString().slice(0, 10),
    ];
    const validRows: string[][] = [
        goodRow,
        [
            secondExpectedUser.lastname,
            secondExpectedUser.firstname,
            secondExpectedUser.email,
            secondExpectedUser.dateOfBirth.toISOString().slice(0, 10),
        ],
    ];

    it("should return all users in file order when the file is valid", () => {
        expect(parseUsers([header, ...validRows])).toEqual({
            ok: true,
            items: [expectedValidUser, secondExpectedUser],
        });
    });

    it("should read cells by header names when the columns are reordered", () => {
        expect(
            parseUsers([
                [header[1], header[0], header[2], header[3]],
                ...validRows,
            ]),
        ).toEqual({
            ok: true,
            items: [
                {
                    ...expectedValidUser,
                    firstname: expectedValidUser.lastname,
                    lastname: expectedValidUser.firstname,
                },
                {
                    ...secondExpectedUser,
                    firstname: secondExpectedUser.lastname,
                    lastname: secondExpectedUser.firstname,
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
            ["lastname", "email", "dateOfBirth"], // firstname is missing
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
        const badRow = ["", "", "not-an-email", ""];

        expect(parseUsers([header, goodRow, badRow])).toEqual({
            ok: false,
            errors: [
                { line: 3, message: "lastname is required" },
                { line: 3, message: "firstname is required" },
                { line: 3, message: "dateOfBirth is required" },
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
        // const row = ['Doe', 'John', email, '2000-01-01'];
        const row = [...goodRow];
        row[2] = email;

        expect(parseUsers([header, row, row])).toEqual({
            ok: false,
            errors: [{ line: 3, message: `email duplicated: ${email}` }],
        });
    });

    it("should detect a duplicate email when only the case differs", () => {
        const email = "JOHN.doe@mail.com";
        // const row = ['Doe', 'John', email];
        const row = [...goodRow];
        row[2] = email;
        const secondRow = [...goodRow];
        secondRow[2] = email;

        expect(parseUsers([header, row, secondRow])).toEqual({
            ok: false,
            errors: [{ line: 3, message: `email duplicated: ${email}` }],
        });
    });
});
