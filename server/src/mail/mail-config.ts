import type { ConfigResult, Env } from "../config/config-types";

// How the server sends emails (Mailpit in dev, Brevo SMTP for a real demo: only the env changes)
export type MailConfig = {
    readonly host: string;
    readonly port: number;
    readonly secure: boolean; // true = TLS from the start (port 465); false = STARTTLS (587) or plain (Mailpit)
    readonly user: string | null; // null = no authentication (Mailpit)
    readonly password: string | null;
    readonly from: string; // "Corelab <no-reply@corelab.test>" or just the address
    readonly appBaseUrl: string; // where the links of the emails point, without the final "/"
};

export const MAIL_VARIABLE_NAMES = [
    "MAIL_HOST",
    "MAIL_PORT",
    "MAIL_SECURE",
    "MAIL_USER",
    "MAIL_PASS",
    "MAIL_FROM",
    "APP_BASE_URL",
] as const;

const REQUIRED_NAMES = ["MAIL_HOST", "MAIL_PORT", "MAIL_FROM", "APP_BASE_URL"] as const;

type VariableName = (typeof MAIL_VARIABLE_NAMES)[number];
type RawEnvironment = Record<VariableName, string>;

const SIMPLE_EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const NAME_AND_EMAIL = /^[^<>]+<([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)>$/; // Name <email>

function readRaw(env: Env): RawEnvironment {
    const raw = {} as RawEnvironment;
    for (const name of MAIL_VARIABLE_NAMES) {
        raw[name] = env[name]?.trim() ?? ""; // undefined and "   " both become ""
    }
    return raw;
}

function isValidPort(value: string): boolean {
    if (!/^\d+$/.test(value)) return false;
    const port = Number(value);
    return port >= 1 && port <= 65535;
}

export function isValidSender(value: string): boolean {
    return SIMPLE_EMAIL.test(value) || NAME_AND_EMAIL.test(value);
}

function isValidBaseUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return (url.protocol === "http:" || url.protocol === "https:") && !value.endsWith("/");
    } catch {
        return false;
    }
}

function checkMissingEnv(raw: RawEnvironment): ConfigResult<MailConfig> | undefined {
    const missing = REQUIRED_NAMES.filter((name) => raw[name] === "");
    if (missing.length > 0) {
        return {
            ok: false,
            missing: missing.map((name) => `${name} is missing`),
            invalid: [],
        };
    }
}

function checkInvalidEnv(raw: RawEnvironment): ConfigResult<MailConfig> | undefined {
    const invalid: string[] = [];

    if (!isValidPort(raw.MAIL_PORT)) {
        invalid.push("MAIL_PORT must be an integer between 1 and 65535");
    }
    if (raw.MAIL_SECURE !== "" && raw.MAIL_SECURE !== "true" && raw.MAIL_SECURE !== "false") {
        invalid.push('MAIL_SECURE must be "true" or "false"');
    }
    // a login without a password (or the opposite) is always a mistake
    if ((raw.MAIL_USER === "") !== (raw.MAIL_PASS === "")) {
        invalid.push("MAIL_USER and MAIL_PASS must be both set or both empty");
    }
    if (!isValidSender(raw.MAIL_FROM)) {
        invalid.push('MAIL_FROM must be an email, or "Name <email>"');
    }
    if (!isValidBaseUrl(raw.APP_BASE_URL)) {
        invalid.push("APP_BASE_URL must be an http(s) URL without a final /");
    }

    if (invalid.length > 0) return { ok: false, missing: [], invalid };
}

export function readMailConfig(env: Env): ConfigResult<MailConfig> {
    const raw = readRaw(env);
    return (
        checkMissingEnv(raw) ??
        checkInvalidEnv(raw) ?? {
            ok: true,
            config: {
                host: raw.MAIL_HOST,
                port: Number(raw.MAIL_PORT),
                secure: raw.MAIL_SECURE === "true",
                user: raw.MAIL_USER === "" ? null : raw.MAIL_USER,
                password: raw.MAIL_PASS === "" ? null : raw.MAIL_PASS,
                from: raw.MAIL_FROM,
                appBaseUrl: raw.APP_BASE_URL,
            },
        }
    );
}
