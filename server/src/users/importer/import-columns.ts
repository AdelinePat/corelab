import { type ImportError } from '../../csv/import-result';

export const MANDATORY_COLUMNS = [
    'lastname',
    'firstname',
    'email',
    'dateOfBirth',
];
export const KNOWN_COLUMNS = [...MANDATORY_COLUMNS, 'role'];

export type ColumnsIndex = {
    lastname: number;
    firstname: number;
    email: number;
    dateOfBirth: number;
    role?: number;
};

export type ColumnsResult =
    | { ok: true; columns: ColumnsIndex }
    | { ok: false; errors: ImportError[] };

function checkDuplicateColumns(
    header: string[],
    known: string[],
    errors: ImportError[],
) {
    // duplicates: a name that appears more than once
    //
    for (const name of known) {
        if (header.filter((cell) => cell === name.toLowerCase()).length > 1) {
            errors.push({ line: 1, message: `duplicate column: ${name}` });
        }
    }
}

function checkUnknownColumns(
    header: string[],
    known: string[],
    errors: ImportError[],
) {
    // unknown columns: anything not in the known list
    const knownLower = known.map((name) => name.toLowerCase());
    for (const cell of header) {
        if (!knownLower.includes(cell)) {
            errors.push({ line: 1, message: `unknown column: ${cell}` });
        }
    }
}

function checkForMissingColumns(
    header: string[],
    mandatoryColumns: string[],
    errors: ImportError[],
) {
    for (const name of mandatoryColumns) {
        if (!header.includes(name.toLowerCase())) {
            errors.push({ line: 1, message: `missing column: ${name}` });
        }
    }
}

export function resolveColumns(headerRow: string[] | undefined): ColumnsResult {
    if (headerRow === undefined) {
        return { ok: false, errors: [{ line: 1, message: 'file is empty' }] };
    }

    const errors: ImportError[] = [];
    const header = headerRow.map((cell) => cell.trim().toLowerCase());

    checkDuplicateColumns(header, KNOWN_COLUMNS, errors);
    checkUnknownColumns(header, KNOWN_COLUMNS, errors);
    checkForMissingColumns(header, MANDATORY_COLUMNS, errors);

    if (errors.length > 0) {
        return { ok: false, errors };
    }

    const roleCol = header.indexOf('role');

    return {
        ok: true,
        columns: {
            lastname: header.indexOf('lastname'),
            firstname: header.indexOf('firstname'),
            email: header.indexOf('email'),
            dateOfBirth: header.indexOf('dateofbirth'),
            role: roleCol === -1 ? undefined : roleCol, // the only column allowed to be absent
        },
    };
}
