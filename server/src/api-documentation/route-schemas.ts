import type { FastifySchema } from "fastify";
import { Role } from "../users/user-types";
import { z } from "zod";
import { ErrorResponseSchema } from "./error-response-schema";

type RouteResponse = z.ZodType | { $ref: string };

type RouteDocumentationOptions = {
    tags: string[];
    summary: string;
    description?: string;
    roles?: Role[];
    authenticated?: boolean;

    body?: z.ZodType;
    params?: z.ZodType;
    querystring?: z.ZodType;
    response?: Record<number, RouteResponse>;

    consumes?: string[];
};

export function routeSchema({
    tags,
    summary,
    description,
    roles,
    authenticated = true,
    body,
    params,
    querystring,
    response,
}: RouteDocumentationOptions): FastifySchema {
    return {
        tags: tags,
        summary,
        ...(description && { description }),

        ...(authenticated && {
            security: [{ bearerAuth: [] }],
        }),

        ...(body && { body }),
        ...(params && { params }),
        ...(querystring && { querystring }),

        response: {
            ...(authenticated && {
                401: ErrorResponseSchema,
            }),
            ...(roles && {
                403: ErrorResponseSchema,
            }),
            ...response,
        },
    } as FastifySchema;
}

export function toFastifyJsonSchema(schema: z.ZodType) {
    return z.toJSONSchema(schema, {
        target: "draft-7",
        unrepresentable: ({ zodSchema }) => {
            if (zodSchema._zod.def.type === "date") {
                return {
                    type: "string",
                    format: "date-time",
                };
            }

            return "throw";
        },
    });
}

export const nullableISOStringDateSchema = () =>
    z.iso
        .datetime({ offset: true })
        .nullable()
        .transform((value) => (value === null ? null : new Date(value)));

export const dateSchema = () =>
    z.iso.datetime({ offset: true }).transform((value) => new Date(value));

export const nullableDateSchema = () => dateSchema().nullable();

export const nullableISOStringOrDateSchema = () =>
    z
        .union([
            z.date(),
            z.iso
                .datetime({ offset: true })
                .transform((value) => new Date(value)),
        ])
        .nullable();

export const bufferSchema = () => z.union([z.instanceof(Buffer), z.string()]);
