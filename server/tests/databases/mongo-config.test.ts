import { describe, it, expect } from "vitest";
import {
    readMongoConfig,
    MONGO_VARIABLE_NAMES,
} from "../../src/databases/mongo-config";
import type { Env } from "../../src/config/config-types";

describe("readMongoConfig", () => {
    const VALID_ENV: Env = {
        MONGO_HOST: "mongo-db",
        MONGO_USER: "ram_user",
        MONGO_PASSWORD: "secret",
        MONGO_DB_LESSONS: "ram",
    };

    it("should return the config when all variables are set", () => {
        expect(readMongoConfig(VALID_ENV)).toEqual({
            ok: true,
            config: {
                host: VALID_ENV.MONGO_HOST,
                database: VALID_ENV.MONGO_DB_LESSONS,
                user: VALID_ENV.MONGO_USER,
                password: VALID_ENV.MONGO_PASSWORD,
            },
        });
    });

    it("should trim the values when they have surrounding whitespace", () => {
        const paddedEnv: Env = { ...VALID_ENV, MONGO_PASSWORD: "    secret " };
        const result = readMongoConfig(paddedEnv);
        if (!result.ok) throw new Error("expected ok result");
        expect(readMongoConfig(paddedEnv)).toMatchObject({
            ok: true,
            config: { password: "secret" },
        });
    });

    it.each(MONGO_VARIABLE_NAMES)(
        "should report %s when it is missing",
        (name) => {
            const missingEnv = { ...VALID_ENV, [name]: undefined };
            expect(readMongoConfig(missingEnv)).toEqual({
                ok: false,
                missing: [`${name} is missing`],
                invalid: [],
            });
        },
    );

    it.each(MONGO_VARIABLE_NAMES)(
        "should report %s when it is blank or whitespace-only",
        (name) => {
            const blankEnv = { ...VALID_ENV, [name]: "   " };
            expect(readMongoConfig(blankEnv)).toEqual({
                ok: false,
                missing: [`${name} is missing`],
                invalid: [],
            });
        },
    );

    it("should report every missing variable when several are absent or blank", () => {
        const missingEnvVariables: Env = {
            ...VALID_ENV,
            MONGO_DB_LESSONS: undefined,
            MONGO_PASSWORD: "     ",
        };
        expect(readMongoConfig(missingEnvVariables)).toEqual({
            ok: false,
            missing: [
                "MONGO_DB_LESSONS is missing",
                "MONGO_PASSWORD is missing",
            ],
            invalid: [],
        });
    });
});
