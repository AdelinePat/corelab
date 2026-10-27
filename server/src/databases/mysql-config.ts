import type { ConfigResult, Env } from "../config/config-types";

export type MysqlConfig = {
    readonly host: string;
    readonly database: string;
    readonly user: string;
    readonly password: string;
};

export const MYSQL_VARIABLE_NAMES = [
    "MYSQL_HOST",
    "MYSQL_DATABASE",
    "MYSQL_USER",
    "MYSQL_PASSWORD",
] as const;

type VariableName = (typeof MYSQL_VARIABLE_NAMES)[number];
type RawEnvironment = Record<VariableName, string>;

export function readMysqlConfig(env: Env): ConfigResult<MysqlConfig> {
    const raw = {} as RawEnvironment;
    const missing: VariableName[] = [];

    for (const name of MYSQL_VARIABLE_NAMES) {
        const value = env[name]?.trim() ?? ""; // undefined and "   " both become ""
        raw[name] = value;
        if (value === "") missing.push(name);
    }

    if (missing.length > 0) {
        return {
            ok: false,
            missing: missing.map((name) => `${name} is missing`),
            invalid: []
        };
    }
    return {
        ok: true,
        config: {
            host: raw.MYSQL_HOST,
            database: raw.MYSQL_DATABASE,
            user: raw.MYSQL_USER,
            password: raw.MYSQL_PASSWORD,
        },
    };
}
