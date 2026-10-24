import { type ColumnsIndex } from "./import-columns";
import { Role, type NewUser } from "../user-types";

export function buildUser(row: string[], columns: ColumnsIndex): NewUser {
    const roleCell =
        columns.role === undefined ? "" : (row[columns.role]?.trim().toLowerCase() ?? "");

    return {
        lastname: row[columns.lastname]?.trim() ?? "",
        firstname: row[columns.firstname]?.trim() ?? "",
        email: row[columns.email]?.trim() ?? "",
        role: roleCell === "" ? Role.Student : (roleCell as Role),
    };
}
