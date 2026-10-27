
import { type ImportError } from "../../csv/import-result";
export type ColumnsIndex = {
    lastname: number;
    firstname: number;
    email: number;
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
        if (header.filter((cell) => cell === name).length > 1) {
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
    for (const cell of header) {
        if (!known.includes(cell)) {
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
        if (!header.includes(name)) {
            errors.push({ line: 1, message: `missing column: ${name}` });
        }
    }
}

export function resolveColumns(headerRow: string[] | undefined): ColumnsResult {
    if (headerRow === undefined) {
        return { ok: false, errors: [{ line: 1, message: "file is empty" }] };
    }

    const errors: ImportError[] = [];
    const header = headerRow.map((cell) => cell.trim().toLowerCase());
    const known = ["lastname", "firstname", "email", "role"];

    checkDuplicateColumns(header, known, errors);
    checkUnknownColumns(header, known, errors);
    checkForMissingColumns(header, ["lastname", "firstname", "email"], errors);

    if (errors.length > 0) {
        return { ok: false, errors };
    }

    const roleCol = header.indexOf("role");

    return {
        ok: true,
        columns: {
            lastname: header.indexOf("lastname"),
            firstname: header.indexOf("firstname"),
            email: header.indexOf("email"),
            role: roleCol === -1 ? undefined : roleCol, // the only column allowed to be absent
        },
    };
}