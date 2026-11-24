import { z } from "zod";

export const ErrorResponseSchema = z.object({
    code: z.string().optional(),
    message: z.string(),
    details: z.unknown().optional(),
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
