import { describe, it, expect } from "vitest";
import type { Env } from "../../src/config/config-types";
import { ConfigError, readRamConfig } from "../../src/config/config";
import { MONGO_VARIABLE_NAMES } from "../../src/databases/mongo-config";

describe("readRamConfig", () => {
    const VALID_ENV: Env = {
        HOST: "localhost",
        PORT: "3000",
        JWT_SECRET: "abcdefghijklmnopqrstuvwxyz1234567890",
        MYSQL_HOST: "sql-db",
        MYSQL_DATABASE: "ram",
        MYSQL_USER: "ram_user",
        MYSQL_PASSWORD: "secret",
        MONGO_HOST: "mongo-db",
        MONGO_USER: "ram_user",
        MONGO_PASSWORD: "secret",
        MONGO_DB_LESSONS: "ram",
    };

    // Fails the test if nothing is thrown, instead of passing silently
    function catchConfigError(env: Env): ConfigError {
        try {
            readRamConfig(env);
        } catch (error) {
            if (error instanceof ConfigError) return error;
            throw error;
        }
        throw new Error("expected readRamConfig to throw a ConfigError");
    }

    it("should return the assembled config when everything is valid", () => {
        expect(readRamConfig(VALID_ENV)).toMatchObject({
            server: { host: "localhost", port: 3000 },
            jwt: { secret: "abcdefghijklmnopqrstuvwxyz1234567890" },
            mysql: {
                host: "sql-db",
                database: "ram",
                user: "ram_user",
                password: "secret",
            },
            mongo: {
                host: "mongo-db",
                database: "ram",
                user: "ram_user",
                password: "secret",
            },
        });
    });

    it("should throw a missing error listing variables from several modules when some are absent", () => {
        const env = { ...VALID_ENV, MYSQL_USER: undefined, JWT_SECRET: "   " };
        const error = catchConfigError(env);
        expect(error.kind).toBe("missing");
        expect(error.problems).toEqual([
            "JWT_SECRET is missing",
            "MYSQL_USER is missing",
        ]);
    });

    it("should throw only the missing error when one variable is missing and another is invalid", () => {
        const env = { ...VALID_ENV, MYSQL_USER: undefined, PORT: "abc" };
        const error = catchConfigError(env);
        expect(error.kind).toBe("missing");
        expect(error.problems).toEqual(["MYSQL_USER is missing"]);
    });

    it("should throw an invalid error listing values from several modules when nothing is missing", () => {
        const env = { ...VALID_ENV, PORT: "abc", JWT_SECRET: "too-short" };
        const error = catchConfigError(env);
        expect(error.kind).toBe("invalid");
        expect(error.problems).toEqual([
            "PORT must be an integer between 1 and 65535",
            "JWT_SECRET must be at least 32 characters",
        ]);
    });
});
