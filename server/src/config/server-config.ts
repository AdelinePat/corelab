import type { ConfigResult, Env } from "./config-types";

export type ServerConfig = { readonly host: string; readonly port: number };

export const SERVER_VARIABLE_NAMES = ["HOST", "PORT"] as const;

type VariableName = (typeof SERVER_VARIABLE_NAMES)[number];
type RawEnvironment = Record<VariableName, string>;

function isValidPort(value: string): boolean {
    if (!/^\d+$/.test(value)) return false; // digits only
    const port = Number(value);
    return port >= 1 && port <= 65535;
}

function readRaw(env: Env): RawEnvironment {
    const raw = {} as RawEnvironment;
    for (const name of SERVER_VARIABLE_NAMES) {
        const value = env[name]?.trim() ?? ""; // undefined and "   " both become ""
        raw[name] = value;
    }
    return raw;
}

function checkMissingEnv(
    raw: RawEnvironment,
): ConfigResult<ServerConfig> | undefined {
    const missing = SERVER_VARIABLE_NAMES.filter((name) => raw[name] === "");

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
): ConfigResult<ServerConfig> | undefined {
    const invalid: string[] = [];

    if (!isValidPort(raw.PORT)) {
        invalid.push("PORT must be an integer between 1 and 65535");
    }

    if (/\s/.test(raw.HOST)) invalid.push("HOST must not contain whitespace");

    if (invalid.length > 0) {
        return {
            ok: false,
            missing: [],
            invalid,
        };
    }
}

export function readServerConfig(env: Env): ConfigResult<ServerConfig> {
    const raw = readRaw(env);
    return (
        checkMissingEnv(raw) ??
        checkInvalidEnv(raw) ?? {
            ok: true,
            config: {
                host: raw.HOST,
                port: Number(raw.PORT),
            },
        }
    );
}
