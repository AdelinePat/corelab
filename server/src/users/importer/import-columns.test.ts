import { describe, it, expect } from 'vitest'
import { resolveColumns } from './import-columns'

describe('resolveColumns', () => {

    it('should resolve positions when the columns are in the expected order', () => {
        expect(resolveColumns(['lastname', 'firstname', 'email', 'role'])).toEqual({
            ok: true,
            columns: { lastname: 0, firstname: 1, email: 2, role: 3 },
        })
    })

    it('should resolve positions when the columns are in any order', () => {
        expect(resolveColumns(['email', 'firstname', 'lastname'])).toEqual({
            ok: true,
            columns: { lastname: 2, firstname: 1, email: 0, role: undefined },
        })
    })

    it('should leave role undefined when the role column is absent', () => {
        const result = resolveColumns(['lastname', 'firstname', 'email'])
        expect(result).toMatchObject({ ok: true })
        if (result.ok) {
            expect(result.columns.role).toBeUndefined()
        }
    })

    it('should ignore case and surrounding spaces when reading the header', () => {
        expect(resolveColumns([' LastName ', 'FIRSTNAME', 'Email'])).toEqual({
            ok: true,
            columns: { lastname: 0, firstname: 1, email: 2, role: undefined },
        })
    })

    it('should return a "file is empty" error when there is no header', () => {
        expect(resolveColumns(undefined)).toEqual({
            ok: false,
            errors: [{ line: 1, message: 'file is empty' }],
        })
    })

    it('should report the missing column when a required column is absent', () => {
        expect(resolveColumns(['lastname', 'email'])).toEqual({
            ok: false,
            errors: [{ line: 1, message: 'missing column: firstname' }],
        })
    })

    it('should report every missing column when several required columns are absent', () => {
        const result = resolveColumns(['role'])
        expect(result).toEqual({
            ok: false,
            errors: [
                { line: 1, message: 'missing column: lastname' },
                { line: 1, message: 'missing column: firstname' },
                { line: 1, message: 'missing column: email' },
            ],
        })
    })

    it('should report the duplicate column when a column appears twice', () => {
        const result = resolveColumns(['lastname', 'firstname', 'email', 'email'])
        expect(result).toEqual({
            ok: false,
            errors: [{ line: 1, message: 'duplicate column: email' }],
        })
    })

    it('should report the unknown column when the header contains an unexpected name', () => {
        const result = resolveColumns(['lastname', 'firstname', 'email', 'phone'])
        expect(result).toEqual({
            ok: false,
            errors: [{ line: 1, message: 'unknown column: phone' }],
        })
    })

    it('should report an unnamed unknown column when the header ends with a trailing separator', () => {
        const result = resolveColumns(['lastname', 'firstname', 'email', ''])
        expect(result).toEqual({
            ok: false,
            errors: [{ line: 1, message: 'unknown column: ' }],
        })
    })
})