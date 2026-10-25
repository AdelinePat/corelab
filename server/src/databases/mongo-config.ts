import type { ConfigResult, Env } from "../config/config-types";

export type MongoConfig = {
    readonly host: string;
    readonly user: string;
    readonly password: string;
    readonly database: string;
};

export const MONGO_VARIABLE_NAMES = [
    "MONGO_HOST",
    "MONGO_DB_LESSONS",
    "MONGO_USER",
    "MONGO_PASSWORD",
] as const;

type VariableName = (typeof MONGO_VARIABLE_NAMES)[number];
type RawEnvironment = Record<VariableName, string>;

export function readMongoConfig(env: Env): ConfigResult<MongoConfig> {
    const raw = {} as RawEnvironment;
    const missing: VariableName[] = [];

    for (const name of MONGO_VARIABLE_NAMES) {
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
            host: raw.MONGO_HOST,
            database: raw.MONGO_DB_LESSONS,
            user: raw.MONGO_USER,
            password: raw.MONGO_PASSWORD,
        },
    };
}
