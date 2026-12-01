import { describe, it, expect } from "vitest";
import type { Env } from "../../src/config/config-types";
import { isValidSender, readMailConfig } from "../../src/mail/mail-config";

// the Mailpit profile: no login, plain SMTP
const MAILPIT_ENV: Env = {
    MAIL_HOST: "mailpit",
    MAIL_PORT: "1025",
    MAIL_FROM: "Corelab <no-reply@corelab.test>",
    APP_BASE_URL: "http://localhost:5173",
};

describe("readMailConfig", () => {
    it("should read the Mailpit profile: no secure, no login", () => {
        expect(readMailConfig(MAILPIT_ENV)).toEqual({
            ok: true,
            config: {
                host: "mailpit",
                port: 1025,
                secure: false,
                user: null,
                password: null,
                from: "Corelab <no-reply@corelab.test>",
                appBaseUrl: "http://localhost:5173",
            },
        });
    });

    it("should read the Brevo profile: login and password", () => {
        const result = readMailConfig({
            ...MAILPIT_ENV,
            MAIL_HOST: "smtp-relay.brevo.com",
            MAIL_PORT: "587",
            MAIL_SECURE: "false",
            MAIL_USER: "login@smtp-brevo.com",
            MAIL_PASS: "smtp-key",
        });

        expect(result.ok && result.config).toMatchObject({
            host: "smtp-relay.brevo.com",
            port: 587,
            secure: false,
            user: "login@smtp-brevo.com",
            password: "smtp-key",
        });
    });

    it("should read MAIL_SECURE=true (port 465)", () => {
        const result = readMailConfig({ ...MAILPIT_ENV, MAIL_PORT: "465", MAIL_SECURE: "true" });
        expect(result.ok && result.config.secure).toBe(true);
    });

    it("should list every missing required variable", () => {
        expect(readMailConfig({ MAIL_HOST: "  " })).toEqual({
            ok: false,
            missing: [
                "MAIL_HOST is missing",
                "MAIL_PORT is missing",
                "MAIL_FROM is missing",
                "APP_BASE_URL is missing",
            ],
            invalid: [],
        });
    });

    it("should list every invalid value", () => {
        const result = readMailConfig({
            ...MAILPIT_ENV,
            MAIL_PORT: "70000",
            MAIL_SECURE: "yes",
            MAIL_FROM: "not an email",
            APP_BASE_URL: "http://localhost:5173/",
        });

        expect(result).toEqual({
            ok: false,
            missing: [],
            invalid: [
                "MAIL_PORT must be an integer between 1 and 65535",
                'MAIL_SECURE must be "true" or "false"',
                'MAIL_FROM must be an email, or "Name <email>"',
                "APP_BASE_URL must be an http(s) URL without a final /",
            ],
        });
    });

    it.each([
        [{ MAIL_USER: "login" }],
        [{ MAIL_PASS: "secret" }],
    ])("should refuse a login without a password, or the opposite: %j", (extra) => {
        const result = readMailConfig({ ...MAILPIT_ENV, ...extra });
        expect(result.ok).toBe(false);
        expect(!result.ok && result.invalid).toEqual(["MAIL_USER and MAIL_PASS must be both set or both empty"]);
    });

    it.each([["ftp://app.test"], ["not a url"]])("should refuse APP_BASE_URL %s", (url) => {
        expect(readMailConfig({ ...MAILPIT_ENV, APP_BASE_URL: url }).ok).toBe(false);
    });
});

describe("isValidSender", () => {
    it.each([["no-reply@corelab.test"], ["Corelab <no-reply@corelab.test>"]])("should accept %s", (from) => {
        expect(isValidSender(from)).toBe(true);
    });

    it.each([["corelab"], ["Corelab <corelab>"], ["<a@b.c> Corelab"]])("should refuse %s", (from) => {
        expect(isValidSender(from)).toBe(false);
    });
});
