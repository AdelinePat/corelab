import argon2 from 'argon2';
import { findUserForLogin } from '../users/user-repository';
import type { Pool } from 'mysql2/promise';
import RamError from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';
import { type LoginResult } from './auth-types';
import { type TokenPayload } from './auth-types';
import { createHash, randomBytes } from 'node:crypto';
import {
    insertRefreshToken,
    deleteRefreshToken,
} from './refresh-token-repository';
import { type UserForLogin } from '../users/user-types';
import { REFRESH_TOKEN_TTL_MS } from './auth-constants';

const DUMMY_HASH = await argon2.hash('anything');

export function hashRefreshToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
}

async function generateAndSaveRefreshToken(
    pool: Pool,
    user: UserForLogin,
): Promise<string> {
    const refreshToken = randomBytes(32).toString('hex');
    const tokenHash = hashRefreshToken(refreshToken);
    await insertRefreshToken(pool, {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    return refreshToken;
}

async function verifyAndGetUser(
    pool: Pool,
    email: string,
    password: string,
): Promise<UserForLogin> {
    const user = await findUserForLogin(pool, email);

    // always run verify, so the timing is the same in both cases
    const hashToCheck = user ? user.passwordHash : DUMMY_HASH;
    const passwordOk = await argon2.verify(hashToCheck, password);

    if (!user || !passwordOk) {
        throw new RamError(ErrorCode.Unauthorized, 'Invalid email or password');
    }
    return user;
}

export async function login(
    pool: Pool,
    signToken: (payload: TokenPayload) => string,
    email: string,
    password: string,
): Promise<LoginResult> {
    const user = await verifyAndGetUser(pool, email, password);
    const accessToken = signToken({ sub: String(user.id), role: user.role }); // TODO what should be the content of the token?
    const refreshToken = await generateAndSaveRefreshToken(pool, user);

    return {
        accessToken,
        refreshToken,
        user: {
            id: user.id,
            firstname: user.firstname,
            lastname: user.lastname,
            email: user.email,
            role: user.role,
            mustChangePassword: user.passwordChangedAt === null,
        },
    };
}

export async function logout(
    pool: Pool,
    refreshToken: string | undefined,
): Promise<void> {
    if (!refreshToken) return;
    const hashedRefreshToken = hashRefreshToken(refreshToken);
    await deleteRefreshToken(pool, hashedRefreshToken);
}

// export async function refresh(pool: Pool, signToken: string, rawToken: string | undefined): Promise<LoginResult> {
//     if (!rawToken) return;

// }