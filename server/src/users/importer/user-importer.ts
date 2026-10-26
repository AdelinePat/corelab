// parseCsv -> validate rows -> list of valid users + errors
import { type NewUser } from "../user-types";
import { validateNewUser } from "../user-validation";
import { type ImportError } from "../../csv/import-result";
import { resolveColumns } from "./import-columns";
import { buildUser } from "./import-rows";
import { type ImportResult } from "../../csv/import-result";


function checkNotOnlyHeader(rows: string[][]): ImportResult<NewUser> | undefined {
    if (rows.length === 1) {
        return {
            ok: false,
            errors: [{ line: 1, message: "no users in file" }],
        };
    }
    return undefined
}

function checkRow(
    line: number,
    user: NewUser,
    seenEmails: Set<string>,
): ImportError[] {
    const messages = validateNewUser(user);

    if (messages.length === 0) {
        const key = user.email.toLowerCase();
        if (seenEmails.has(key)) {
            return [{ line, message: `email duplicated: ${user.email}` }];
        }
        seenEmails.add(key);
    }

    return messages.map((message) => ({ line, message }));
}

export function parseUsers(rows: string[][]): ImportResult<NewUser> {
    const users: NewUser[] = [];
    const errors: ImportError[] = [];
    const seenEmails = new Set<string>();

    const onlyHeader = checkNotOnlyHeader(rows);
    if (onlyHeader) {
        return onlyHeader;
    }

    const result = resolveColumns(rows[0]);
    if (!result.ok) {
        return result; // here result is the failure shape
    }

    for (const [index, row] of rows.slice(1).entries()) {
        const line = index + 2; // skip header row
        const user = buildUser(row, result.columns);
        const rowErrors = checkRow(line, user, seenEmails);
        if (rowErrors.length === 0) {
            users.push(user);
        } else {
            errors.push(...rowErrors);
        }
    }

    return errors.length > 0 ? { ok: false, errors } : { ok: true, items: users };
}
