import { describe, it, expect } from "vitest";
import type { Env } from "../../src/config/config-types";
import { readJwtConfig } from "../../src/config/jwt-config";

describe("readJwtConfig", () => {
    const VALID_ENV: Env = {
        JWT_SECRET: "abcdefghijklmnopqrstuvwxyz1234567890",
    };

    it("should return the config when JWT_SECRET is set and long enough", () => {
        const result = readJwtConfig(VALID_ENV);
        expect(result).toEqual({
            ok: true,
            config: {
                secret: VALID_ENV.JWT_SECRET,
            },
        });
    });

    it.each(["   ", undefined])(
        "should report JWT_SECRET as missing when its value is %s",
        (jwtSecret) => {
            const missingEnv = { ...VALID_ENV, JWT_SECRET: jwtSecret };
            expect(readJwtConfig(missingEnv)).toEqual({
                ok: false,
                missing: ["JWT_SECRET is missing"],
                invalid: [],
            });
        },
    );

    it("should accept a secret of exactly 32 characters", () => {
        const env = { ...VALID_ENV, JWT_SECRET: "a".repeat(32) };
        expect(readJwtConfig(env)).toEqual({
            ok: true,
            config: {
                secret: "a".repeat(32),
            },
        });
    });

    it.each([1, 31])(
        "should report JWT_SECRET as invalid when it is %s characters long",
        (length) => {
            const env = { ...VALID_ENV, JWT_SECRET: "a".repeat(length) };
            expect(readJwtConfig(env)).toEqual({
                ok: false,
                missing: [],
                invalid: ["JWT_SECRET must be at least 32 characters"],
            });
        },
    );
});
