import { Role } from "./user-types";
import { routeSchema } from "../api-documentation/route-schemas";
import { z } from "zod";
import { ErrorResponseSchema } from "../api-documentation/error-response-schema";
import { bufferSchema } from "../api-documentation/route-schemas";
import { UserSchema } from "./user-types";
import { UserWithActiveFlagSchema } from "./user-types";
const tag = "Users";

export const importUsersBodySchema = z.strictObject({
    file: bufferSchema(),
});

export type ImportUsersRequest = z.infer<typeof importUsersBodySchema>;

const ListUsersQuerySchema = z.strictObject({
    role: z.enum(Role).optional(),
});
export type ListUsersQuery = z.infer<typeof ListUsersQuerySchema>;

export const listUsersSchema = routeSchema({
    tags: [tag],
    summary: "List users",
    description: "List users with or without role filter",
    roles: [Role.Admin],
    querystring: ListUsersQuerySchema,
    response: {
        200: z.array(UserWithActiveFlagSchema),
        400: ErrorResponseSchema,
    },
});

export const importUsersSchema = routeSchema({
    tags: [tag],
    summary: "Import users list",
    description: "Import users list from a csv file",
    roles: [Role.Admin],
    body: importUsersBodySchema,
    consumes: ["multipart/form-data"],
    response: {
        204: z.null(),
        400: ErrorResponseSchema,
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