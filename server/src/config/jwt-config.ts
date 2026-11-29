import type { ConfigResult, Env } from "./config-types";

export type JwtConfig = { readonly secret: string };

export const JWT_VARIABLE_NAMES = ["JWT_SECRET"] as const;

type VariableName = (typeof JWT_VARIABLE_NAMES)[number];
type RawEnvironment = Record<VariableName, string>;

function readRaw(env: Env): RawEnvironment {
    const raw = {} as RawEnvironment;
    for (const name of JWT_VARIABLE_NAMES) {
        const value = env[name]?.trim() ?? ""; // undefined and "   " both become ""
        raw[name] = value;
    }
    return raw;
}

function checkMissingEnv(
    raw: RawEnvironment,
): ConfigResult<JwtConfig> | undefined {
    const missing = JWT_VARIABLE_NAMES.filter((name) => raw[name] === "");

    if (missing.length > 0) {
        return {
            ok: false,
            missing: missing.map((name) => `${name} is missing`),
            invalid: [],
        };
    }
}

function checkInvalidEnv(
    raw: RawEnvironment,
): ConfigResult<JwtConfig> | undefined {
    const invalid: string[] = [];

    const JWT_SECRET_MIN_LENGTH = 32;

    if (raw.JWT_SECRET.length < JWT_SECRET_MIN_LENGTH) {
        invalid.push(
            `JWT_SECRET must be at least ${JWT_SECRET_MIN_LENGTH} characters`,
        );
    }

    if (invalid.length > 0) {
        return {
            ok: false,
            missing: [],
            invalid,
        };
    }
}

export function readJwtConfig(env: Env): ConfigResult<JwtConfig> {
    const raw = readRaw(env);
    return (
        checkMissingEnv(raw) ??
        checkInvalidEnv(raw) ?? {
            ok: true,
            config: {
                secret: raw.JWT_SECRET,
            },
        }
    );
}
