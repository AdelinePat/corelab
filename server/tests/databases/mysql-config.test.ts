import { describe, it, expect } from "vitest";
import {
    readMysqlConfig,
    MYSQL_VARIABLE_NAMES,
} from "../../src/databases/mysql-config";
import type { Env } from "../../src/config/config-types";

describe("readMysqlConfig", () => {
    const VALID_ENV: Env = {
        MYSQL_HOST: "sql-db",
        MYSQL_DATABASE: "ram",
        MYSQL_USER: "ram_user",
        MYSQL_PASSWORD: "secret",
    };

    it("should return the config when all variables are set", () => {
        expect(readMysqlConfig(VALID_ENV)).toEqual({
            ok: true,
            config: {
                host: VALID_ENV.MYSQL_HOST,
                database: VALID_ENV.MYSQL_DATABASE,
                user: VALID_ENV.MYSQL_USER,
                password: VALID_ENV.MYSQL_PASSWORD,
            },
        });
    });

    it("should trim the values when they have surrounding whitespace", () => {
        const paddedEnv: Env = { ...VALID_ENV, MYSQL_PASSWORD: "    secret " };
        const result = readMysqlConfig(paddedEnv);
        if (!result.ok) throw new Error("expected ok result");
        expect(readMysqlConfig(paddedEnv)).toMatchObject({
            ok: true,
            config: { password: "secret" },
        });
    });

    it.each(MYSQL_VARIABLE_NAMES)(
        "should report %s when it is missing",
        (name) => {
            const missingEnv = { ...VALID_ENV, [name]: undefined };
            expect(readMysqlConfig(missingEnv)).toEqual({
                ok: false,
                missing: [`${name} is missing`],
                invalid: [],
            });
        },
    );

    it.each(MYSQL_VARIABLE_NAMES)(
        "should report %s when it is blank or whitespace-only",
        (name) => {
            const blankEnv = { ...VALID_ENV, [name]: "   " };
            expect(readMysqlConfig(blankEnv)).toEqual({
                ok: false,
                missing: [`${name} is missing`],
                invalid: [],
            });
        },
    );

    it("should report every missing variable when several are absent or blank", () => {
        const missingEnvVariables: Env = {
            ...VALID_ENV,
            MYSQL_DATABASE: undefined,
            MYSQL_PASSWORD: "     ",
        };
        expect(readMysqlConfig(missingEnvVariables)).toEqual({
            ok: false,
            missing: ["MYSQL_DATABASE is missing", "MYSQL_PASSWORD is missing"],
            invalid: [],
        });
    });
});
