import { describe, it, expect } from "vitest";
import type { Env } from "../../src/config/config-types";
import {
    readServerConfig,
    SERVER_VARIABLE_NAMES,
} from "../../src/config/server-config";

describe("readServerConfig", () => {
    const VALID_ENV: Env = {
        HOST: "localhost",
        PORT: "3000",
    };

    it("should return the config with a numeric port when HOST and PORT are valid", () => {
        const result = readServerConfig(VALID_ENV);
        expect(result).toEqual({
            ok: true,
            config: {
                host: "localhost",
                port: 3000,
            },
        });
    });

    it.each(SERVER_VARIABLE_NAMES)(
        "should report %s when it is missing",
        (name) => {
            const missingEnv = { ...VALID_ENV, [name]: undefined };
            expect(readServerConfig(missingEnv)).toEqual({
                ok: false,
                missing: [`${name} is missing`],
                invalid: [],
            });
        },
    );

    it.each(["1", "65535"])(
        "should accept port when PORT value is %s",
        (port) => {
            const env = { ...VALID_ENV, PORT: port };
            expect(readServerConfig(env)).toEqual({
                ok: true,
                config: {
                    host: "localhost",
                    port: Number(port),
                },
            });
        },
    );

    it.each(["0", "65536", "-1", "3.14", "abc", "1e3", "0x50"])(
        "should report PORT as invalid when PORT value is %s",
        (port) => {
            const env = { ...VALID_ENV, PORT: port };
            expect(readServerConfig(env)).toEqual({
                ok: false,
                missing: [],
                invalid: ["PORT must be an integer between 1 and 65535"],
            });
        },
    );

    it("should report HOST as invalid when HOST value contains whitespace", () => {
        const env = { ...VALID_ENV, HOST: "local  host" };
        expect(readServerConfig(env)).toEqual({
            ok: false,
            missing: [],
            invalid: ["HOST must not contain whitespace"],
        });
    });

    it("should report only missing, with invalid empty, when one variable is missing and another is invalid", () => {
        const env = { HOST: "local host", PORT: undefined };
        expect(readServerConfig(env)).toEqual({
            ok: false,
            missing: ["PORT is missing"],
            invalid: [],
        });
    });
});
