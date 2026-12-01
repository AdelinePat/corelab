import { Role } from "./user-types";
import { routeSchema } from "../api-documentation/route-schemas";
import { z } from "zod";
import { ErrorResponseSchema } from "../api-documentation/error-response-schema";
import { bufferSchema } from "../api-documentation/route-schemas";
import { UserSchema } from "./user-types";
import { UserWithActiveFlagSchema } from "./user-types";
import { InviteStatus, PasswordTokenPurpose } from "../auth/password-token-types";
const tag = "Users";

export const importUsersBodySchema = z.strictObject({
    file: bufferSchema(),
});

export type ImportUsersRequest = z.infer<typeof importUsersBodySchema>;

const ListUsersQuerySchema = z.strictObject({
    role: z.enum(Role).optional(),
    // "true": only the active users that are in no class (to fill a class)
    withoutClass: z.enum(["true", "false"]).optional(),
});
export type ListUsersQuery = z.infer<typeof ListUsersQuerySchema>;

export const listUsersSchema = routeSchema({
    tags: [tag],
    summary: "List users",
    description:
        "List users with or without role filter. withoutClass=true: only the active users that are in no class " +
        "(a student can be in one class only), for the list of students a class can take.",
    roles: [Role.Admin],
    querystring: ListUsersQuerySchema,
    response: {
        200: z.array(UserWithActiveFlagSchema),
        400: ErrorResponseSchema,
    },
});

// what the import answers: the new users, and for each one whether its invitation email left
export const ImportUsersResultSchema = z.strictObject({
    importedCount: z.number().int(),
    createdUsers: z.array(z.strictObject({ id: z.number().int(), email: z.string() })),
    invites: z.array(
        z.strictObject({
            userId: z.number().int(),
            email: z.string(),
            status: z.enum(InviteStatus),
        }),
    ),
});

export const importUsersSchema = routeSchema({
    tags: [tag],
    summary: "Import users list",
    description:
        "Import users list from a csv file. Each new user gets an email with a link to choose their password " +
        "(valid 7 days). A mail problem does not fail the import: that user is listed with status \"failed\" " +
        "and the admin can send a new link.",
    roles: [Role.Admin],
    body: importUsersBodySchema,
    consumes: ["multipart/form-data"],
    response: {
        201: ImportUsersResultSchema,
        400: ErrorResponseSchema,
        409: ErrorResponseSchema,
        422: ErrorResponseSchema,
    },
});

export const UserParamsSchema = z.strictObject({
    userId: z.coerce.number().int().min(1),
});

export const ResendInviteResultSchema = z.strictObject({
    purpose: z.enum(PasswordTokenPurpose),
});

export const resendInviteSchema = routeSchema({
    tags: [tag],
    summary: "Send a new password link to a user",
    description:
        "An invitation (7 days) if the user never chose a password, otherwise a reset link (1 hour). " +
        "The previous links of the user stop working. 502 if the email could not be sent.",
    roles: [Role.Admin],
    params: UserParamsSchema,
    response: {
        200: ResendInviteResultSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
        502: ErrorResponseSchema,
    },
});

export const getMyProfileSchema = routeSchema({
    tags: [tag],
    summary: "Get my profile",
    description: "Get the authenticated user's profile",
    response: {
        200: UserSchema,
        400: ErrorResponseSchema,
    },
});