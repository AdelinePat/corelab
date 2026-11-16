import { describe, it, expect } from "vitest";
import { parseCsv } from "../../src/csv/csv-parser";
import { CsvParseError } from "../../src/csv/csv-parse-error";
import { ErrorCode } from "../../src/errors/error-code";

describe("parseCsv", () => {
    // One object per case: a name, the text going in, the rows we expect out.
    const validCases = [
        {
            name: "simple rows",
            input: "a;b\nc;d",
            expected: [
                ["a", "b"],
                ["c", "d"],
            ],
        },
        {
            name: "a quoted cell containing the separator",
            input: '"a;b";c',
            expected: [["a;b", "c"]],
        },
        {
            name: "a quoted cell containing a line break",
            input: '"a\nb";c',
            expected: [["a\nb", "c"]],
        },
        {
            name: "an escaped quote inside a cell",
            input: '"say ""hi""";c',
            expected: [['say "hi"', "c"]],
        },
        {
            name: "a BOM at the start of the file",
            input: "\uFEFFa;b",
            expected: [["a", "b"]],
        },
        {
            name: "Windows line endings",
            input: "a;b\r\nc;d",
            expected: [
                ["a", "b"],
                ["c", "d"],
            ],
        },
        {
            name: "trailing blank lines",
            input: "a;b\n\n",
            expected: [["a", "b"]],
        },
        {
            name: "spaces around the cells",
            input: " a ; b ",
            expected: [["a", "b"]],
        },
        {
            name: "rows of different length",
            input: "a;b\nc",
            expected: [["a", "b"], ["c"]],
        },
        { name: "an empty string", input: "", expected: [] },
    ];

    // it.each runs the same test once per object. $name is replaced in the report.
    it.each(validCases)(
        "should parse the rows when the input has $name",
        ({ input, expected }) => {
            expect(parseCsv(input)).toEqual(expected);
        },
    );

    it("should split cells on the custom separator when one is given", () => {
        expect(parseCsv("a,b", { separator: "," })).toEqual([["a", "b"]]);
    });

    it("should throw CsvParseError when quotes are malformed", () => {
        expect(() => parseCsv('"abc;d')).toThrow(CsvParseError);
    });

    it("should throw a CsvInvalid error when quotes are malformed", () => {
        let error: unknown;
        try {
            parseCsv('"abc;d');
        } catch (e) {
            error = e;
        }

        expect(error).toBeInstanceOf(CsvParseError);
        expect((error as CsvParseError).code).toBe(ErrorCode.CsvInvalid);
    });
});
