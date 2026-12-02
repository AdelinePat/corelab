import type { ConfigResult, Env } from "./config-types";

export type TlsConfig =
    | { readonly enabled: false }
    | {
          readonly enabled: true;
          readonly keyPath: string;
          readonly certPath: string;
      };

export function readTlsConfig(env: Env): ConfigResult<TlsConfig> {
    const value = env.TLS?.trim().toLowerCase();

    if (value === undefined || value === "" || value === "false") {
        return {
            ok: true,
            config: { enabled: false },
        };
    }

    if (value !== "true") {
        return {
            ok: false,
            missing: [],
            invalid: ["TLS must be either true or false"],
        };
    }

    return {
        ok: true,
        config: {
            enabled: true,
            keyPath: "/app/certs/localhost-key.pem",
            certPath: "/app/certs/localhost.pem",
        },
    };
}