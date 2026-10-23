import { describe, it, expect } from 'vitest'
import { parseCsv } from './csv-parser'
import { CsvParseError } from './csv-parse-error'

describe('parseCsv', () => {

    // One object per case: a name, the text going in, the rows we expect out.
    const validCases = [
        { name: 'simple rows',                  input: 'a;b\nc;d',          expected: [['a', 'b'], ['c', 'd']] },
        { name: 'quoted cell with separator',   input: '"a;b";c',           expected: [['a;b', 'c']] },
        { name: 'quoted cell with line break',  input: '"a\nb";c',          expected: [['a\nb', 'c']] },
        { name: 'escaped quote in a cell',      input: '"say ""hi""";c',    expected: [['say "hi"', 'c']] },
        { name: 'BOM at start of file',         input: '\uFEFFa;b',         expected: [['a', 'b']] },
        { name: 'Windows line endings',         input: 'a;b\r\nc;d',        expected: [['a', 'b'], ['c', 'd']] },
        { name: 'trailing blank lines',         input: 'a;b\n\n',           expected: [['a', 'b']] },
        { name: 'spaces around cells trimmed',  input: ' a ; b ',           expected: [['a', 'b']] },
        { name: 'rows of different length',     input: 'a;b\nc',            expected: [['a', 'b'], ['c']] },
        { name: 'empty string',                 input: '',                  expected: [] },
    ]

    // it.each runs the same test once per object. $name is replaced in the report.
    it.each(validCases)('parses: $name', ({ input, expected }) => {
        expect(parseCsv(input)).toEqual(expected)
    })

    it('uses a custom separator', () => {
        expect(parseCsv('a,b', { separator: ',' })).toEqual([['a', 'b']])
    })

    it('throws CsvParseError on malformed quotes', () => {
        expect(() => parseCsv('"abc;d')).toThrow(CsvParseError)
    })

    it('keeps the original library error as cause', () => {
        try {
            parseCsv('"abc;d')
        } catch (e) {
            expect((e as CsvParseError).cause).toBeDefined()
        }
    })
})