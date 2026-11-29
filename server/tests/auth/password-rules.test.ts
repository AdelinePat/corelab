import { describe, it, expect } from "vitest";
import { findPasswordProblems } from "../../src/auth/password-rules";
import { PASSWORD_MIN_LENGTH } from "../../src/auth/auth-constants";

describe("findPasswordProblems", () => {
    it("should find no problem when the password follows every rule", () => {
        expect(findPasswordProblems("NewPassword456!")).toEqual([]);
    });

    it("should accept accented letters", () => {
        expect(findPasswordProblems("Élève-Sécurité9")).toEqual([]);
    });

    // one line per broken rule: the password, the problem we expect
    it.each<[string, string, string]>([
        ["too short", "Short1!a", `at least ${PASSWORD_MIN_LENGTH} characters`],
        ["without uppercase", "alllowercase123!", "at least one uppercase letter"],
        ["without lowercase", "ALLUPPERCASE123!", "at least one lowercase letter"],
        ["without digit", "NoDigitsHere!!!", "at least one digit"],
        ["without special character", "NoSpecialChar123", "at least one special character"],
    ])("should report the broken rule when the password is %s", (_name, password, problem) => {
        expect(findPasswordProblems(password)).toEqual([problem]);
    });

    it("should report every broken rule at once", () => {
        expect(findPasswordProblems("")).toHaveLength(5);
    });

    it("should count characters, not bytes", () => {
        // 12 characters, but more than 12 bytes because of the accents
        expect(findPasswordProblems("Éééééééééé1!")).toEqual([]);
    });
});
