import type {  RowDataPacket } from "mysql2/promise";
import type {
    User,
    UserForLogin,
    UserWithActiveFlag,
    UserWithPasswordDate,
} from "./user-types";
import { Role } from "./user-types";


function toUser(row: RowDataPacket): User {
    return {
        id: row.id,
        lastname: row.lastname,
        firstname: row.firstname,
        email: row.email,
        role: row.role as Role,
    };
}

export function toUserWithActiveFlag(row: RowDataPacket): UserWithActiveFlag {
    return {
        ...toUser(row),
        isActive: row.deleted_at === null,
    };
}

export function toUserWithPasswordDate(row: RowDataPacket): UserWithPasswordDate {
    return {
        ...toUser(row),
        passwordChangedAt: row.password_changed_at ?? null,
    };
}

export function toUserForLogin(row: RowDataPacket): UserForLogin {
    return {
        ...toUserWithPasswordDate(row),
        passwordHash: row.password_hash,
    };
}
