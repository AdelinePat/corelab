import argon2 from 'argon2';
import { findUserForLogin } from '../users/user-repository';
import type { Pool } from 'mysql2/promise';
import RamError from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';
import { type LoginResult } from './auth-types';
import { type TokenPayload } from './auth-types';

const DUMMY_HASH = await argon2.hash('anything');

export async function login(
    pool: Pool,
    signToken: (payload: TokenPayload) => string,
    email: string,
    password: string,
): Promise<LoginResult> {
    const user = await findUserForLogin(pool, email);

    // always run verify, so the timing is the same in both cases
    const hashToCheck = user ? user.passwordHash : DUMMY_HASH;
    const passwordOk = await argon2.verify(hashToCheck, password);

    if (!user || !passwordOk) {
        throw new RamError(ErrorCode.Unauthorized, 'Invalid email or password');
    }

    const token = signToken({ sub: String(user.id), role: user.role }); // TODO what should be the content of the token?

    return {
        token,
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
