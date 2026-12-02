import { z } from "zod";

// why a set-password link was sent: it decides its lifetime and the words of the email
export enum PasswordTokenPurpose {
    Invite = "invite", // a new user chooses their first password
    Reset = "reset", // a user who forgot it (or an admin sent a new link)
}

export const NewPasswordTokenSchema = z.strictObject({
    userId: z.number().int(),
    tokenHash: z.string().regex(/^[a-f0-9]{64}$/i),
    purpose: z.enum(PasswordTokenPurpose),
    expiresAt: z.date(),
});
export type NewPasswordToken = z.infer<typeof NewPasswordTokenSchema>;

export const PasswordTokenSchema = NewPasswordTokenSchema.extend({
    usedAt: z.date().nullable(),
});
export type PasswordToken = z.infer<typeof PasswordTokenSchema>;

// one line of the import answer: did the invitation email leave?
export enum InviteStatus {
    Sent = "sent",
    Failed = "failed",
}
