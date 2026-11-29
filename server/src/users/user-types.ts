
import { z } from "zod";

export enum Role {
    Student = "student",
    Admin = "admin",
}

// Shared fields
const userFields = {
    lastname: z.string(),
    firstname: z.string(),
    email: z.email(),
};

const userIdentityFields = {
    id: z.number().int(),
    ...userFields,
    role: z.enum(Role),
};


// What the importer produces
export const NewUserSchema = z.strictObject({
    ...userFields,
    dateOfBirth: z.date().optional(),
    role: z.enum(Role).optional(),
});

export type NewUser = z.infer<typeof NewUserSchema>;


// What the repository creates in the DB
export const NewUserRecordSchema = NewUserSchema.extend({
    role: z.enum(Role),
    passwordHash: z.string(),
});

export type NewUserRecord = z.infer<typeof NewUserRecordSchema>;


// What comes back from the DB
export const UserSchema = z.strictObject(userIdentityFields);

export type User = z.infer<typeof UserSchema>;


// User with password change date
export const UserWithPasswordDateSchema = UserSchema.extend({
    passwordChangedAt: z.date().nullable(),
});

export type UserWithPasswordDate =
    z.infer<typeof UserWithPasswordDateSchema>;


// User with active flag
export const UserWithActiveFlagSchema = UserSchema.extend({
    isActive: z.boolean(),
});

export type UserWithActiveFlag =
    z.infer<typeof UserWithActiveFlagSchema>;


// User for login
export const UserForLoginSchema = UserWithPasswordDateSchema.extend({
    passwordHash: z.string(),
});

export type UserForLogin = z.infer<typeof UserForLoginSchema>;
