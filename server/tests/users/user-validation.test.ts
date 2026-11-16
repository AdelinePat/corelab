import { describe, it, expect } from "vitest";
import { validateNewUser } from "../../src/users/user-validation";
import { Role, type NewUser } from "../../src/users/user-types";

describe("validateNewUser", () => {
    const dateOfBirth = new Date("2000-01-01T00:00:00Z");
    // A valid user used as a base. Each test copies it and breaks ONE thing,
    // so a failing test points straight at the rule that broke.
    const validUser: NewUser = {
        lastname: "Doe",
        firstname: "John",
        email: "john.doe@school.com",
        dateOfBirth,
    };

    it("should accept the user when it is valid and has no role", () => {
        expect(validateNewUser(validUser)).toEqual([]);
    });

    it("should accept the user when it is valid and has a role", () => {
        expect(validateNewUser({ ...validUser, role: Role.Admin })).toEqual([]);
    });

    it.each(["", "   "])(
        "should reject the user when lastname is blank: %j",
        (lastname) => {
            expect(validateNewUser({ ...validUser, lastname })).toEqual([
                "lastname is required",
            ]);
        },
    );

    it.each(["", "   "])(
        "should reject the user when firstname is blank: %j",
        (firstname) => {
            expect(validateNewUser({ ...validUser, firstname })).toEqual([
                "firstname is required",
            ]);
        },
    );

    it.each(["", "   "])(
        'should report only "email is required" when email is blank: %j',
        (email) => {
            expect(validateNewUser({ ...validUser, email })).toEqual([
                "email is required",
            ]);
        },
    );

    it.each(["john", "john@school", "john school@x.com", "@x.com", "a@@x.com"])(
        "should reject the user when email is invalid: %j",
        (email) => {
            expect(validateNewUser({ ...validUser, email })).toEqual([
                "invalid email",
            ]);
        },
    );

    it("should accept the user when email has surrounding spaces", () => {
        expect(
            validateNewUser({ ...validUser, email: "  john@school.com  " }),
        ).toEqual([]);
    });

    it("should reject the user when role is unknown", () => {
        // the cast is how a bad CSV value could sneak in at runtime
        const user = { ...validUser, role: "moderator" as Role };
        expect(validateNewUser(user)).toEqual(["invalid role"]);
    });

    it("should report every problem in order when several fields are invalid", () => {
        const user = {
            lastname: "",
            firstname: " ",
            email: "nope",
            dateOfBirth: undefined,
            role: "moderator" as Role,
        };
        expect(validateNewUser(user)).toEqual([
            "lastname is required",
            "firstname is required",
            "dateOfBirth is required",
            "invalid email",
            "invalid role",
        ]);
    });
});
