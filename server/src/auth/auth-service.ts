import argon2 from "argon2";
import {
    findUserForLoginByEmail,
    findUserById,
    findUserForLoginById,
    updatePassword,
} from "../users/user-repository";
import type { Pool, PoolConnection } from "mysql2/promise";
import { type Queryable } from "../databases/mysql-connection";
import { findPasswordProblems } from "./password-rules";
import type {
    TokenPayload,
    RefreshToken,
    LoginResult,
    AuthenticatedUser,
    SignToken,
} from "./auth-types";
import { generateRawToken, hashToken } from "./token-hash";
import {
    consumePasswordToken,
    findPasswordToken,
    invalidatePasswordTokensOfUser,
} from "./password-token-repository";
import {
    insertRefreshToken,
    deleteRefreshToken,
    findRefreshToken,
    deleteRefreshTokenByUserId,
} from "./refresh-token-repository";
import { REFRESH_TOKEN_TTL_MS } from "./auth-constants";
import type { UserForLogin, UserWithPasswordDate } from "../users/user-types";
import {
    InvalidRefreshError,
    UnauthorizedError,
    WrongCurrentPasswordError,
    WeakPasswordError,
    SamePasswordError,
    WrongCredentialsError,
    InvalidPasswordTokenError,
} from "./auth-error";

const DUMMY_HASH = await argon2.hash("anything");

export function hashRefreshToken(raw: string): string {
    return hashToken(raw);
}

function doesPasswordMustChange(passwordChangedAt: Date | null): boolean {
    return passwordChangedAt === null;
}

function toAuthenticatedUser(user: UserWithPasswordDate): AuthenticatedUser {
    return {
        id: user.id,
        firstname: user.firstname,
        lastname: user.lastname,
        email: user.email,
        role: user.role,
        mustChangePassword: doesPasswordMustChange(user.passwordChangedAt),
    };
}

// db: the pool, or a connection when it must happen inside a transaction
async function generateAndSaveRefreshToken(
    db: Queryable,
    userId: number,
): Promise<string> {
    const refreshToken = generateRawToken();
    const tokenHash = hashRefreshToken(refreshToken);
    await insertRefreshToken(db, {
        userId,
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
    const user = await findUserForLoginByEmail(pool, email);

    // always run verify, so the timing is the same in both cases
    const hashToCheck = user ? user.passwordHash : DUMMY_HASH;
    const passwordOk = await argon2.verify(hashToCheck, password);

    if (!user || !passwordOk) {
        throw new WrongCredentialsError();
    }
    return user;
}

export async function login(
    pool: Pool,
    signToken: SignToken,
    email: string,
    password: string,
): Promise<LoginResult> {
    // refuse a password that breaks the rules, before any database call
    checkNewPassword(password)

    const user = await verifyAndGetUser(pool, email, password);
    const accessToken = signToken({
        sub: String(user.id),
        role: user.role,
        mustChangePassword: doesPasswordMustChange(user.passwordChangedAt),
    }); // TODO what should be the content of the token?
    const refreshToken = await generateAndSaveRefreshToken(pool, user.id);

    return {
        accessToken,
        refreshToken,
        user: toAuthenticatedUser(user),
    };
}

export async function logout(
    pool: Pool,
    rawRefreshToken: string | undefined,
): Promise<void> {
    if (!rawRefreshToken) return;
    const hashedRefreshToken = hashRefreshToken(rawRefreshToken);
    await deleteRefreshToken(pool, hashedRefreshToken);
}

function checkAndHashOldRefreshToken(
    oldRefreshToken: string | undefined,
): string {
    if (!oldRefreshToken) throw new InvalidRefreshError();
    // Hash the token
    const oldRefreshTokenHash = hashRefreshToken(oldRefreshToken);
    return oldRefreshTokenHash;
}

async function checkAndFindRefreshToken(
    pool: Pool,
    oldRefreshTokenHash: string,
): Promise<RefreshToken> {
    // Get token from db
    const storedRefreshToken = await findRefreshToken(
        pool,
        oldRefreshTokenHash,
    );
    if (!storedRefreshToken) throw new InvalidRefreshError();
    return storedRefreshToken;
}

async function deleteOldRefreshToken(pool: Pool, oldRefreshTokenHash: string) {
    // Delete refresh token
    const wasDeleted = await deleteRefreshToken(pool, oldRefreshTokenHash);
    if (!wasDeleted) throw new InvalidRefreshError();
}

export async function refresh(
    pool: Pool,
    signToken: SignToken, // callback, from the route
    oldRefreshToken: string | undefined, // the cookie value
): Promise<LoginResult> {
    const oldRefreshTokenHash = checkAndHashOldRefreshToken(oldRefreshToken);
    const storedRefreshToken = await checkAndFindRefreshToken(
        pool,
        oldRefreshTokenHash,
    );
    await deleteOldRefreshToken(pool, oldRefreshTokenHash);

    // Check token expiration date
    if (storedRefreshToken.expiresAt <= new Date())
        throw new InvalidRefreshError();

    // get user
    const user = await findUserById(pool, storedRefreshToken.userId);
    if (!user) throw new InvalidRefreshError();

    // Create new token
    // const accessToken = signToken({ sub: String(user.id), role: user.role });
    // const newRefreshToken = await generateAndSaveRefreshToken(pool, user.id);
    const { accessToken, refreshToken } = await issueTokens(
        pool,
        user,
        signToken,
    );

    return {
        accessToken,
        refreshToken,
        user: toAuthenticatedUser(user),
    };
}

async function issueTokens(
    db: Queryable,
    user: UserWithPasswordDate,
    signToken: (payload: TokenPayload) => string,
): Promise<{ accessToken: string; refreshToken: string }> {
    // Create new token
    const accessToken = signToken({
        sub: String(user.id),
        role: user.role,
        mustChangePassword: doesPasswordMustChange(user.passwordChangedAt),
    });
    const newRefreshToken = await generateAndSaveRefreshToken(db, user.id);

    return {
        accessToken,
        refreshToken: newRefreshToken,
    };
}

async function assertCurrentPassword(
    user: UserForLogin,
    password: string,
): Promise<void> {
    // Check current password
    const isPasswordOk = await argon2.verify(user.passwordHash, password);
    if (!isPasswordOk) throw new WrongCurrentPasswordError();
}

function validateNewPassword(
    newPassword: string,
    currentPassword: string,
): void {
    if (newPassword === currentPassword) throw new SamePasswordError();
    checkNewPassword(newPassword)
}

// update the password, revoke every old session and open the new one,
// all or nothing: a failure in the middle can never leave the new password
// saved while the old refresh tokens still work.
// firstStep: an extra check/write done first, in the same transaction
// (set-password uses it to consume the link: no new password without a valid link).
async function replacePasswordAndSessions(
    pool: Pool,
    signToken: SignToken,
    userId: number,
    newPasswordHash: string,
    firstStep?: (conn: PoolConnection) => Promise<void>,
): Promise<LoginResult> {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        if (firstStep) await firstStep(conn);

        const updated = await updatePassword(conn, userId, newPasswordHash);
        if (!updated) throw new UnauthorizedError();

        // revoke ALL old refresh tokens, before storing the new one
        await deleteRefreshTokenByUserId(conn, userId);

        // start a fresh session (the user now has a passwordChangedAt)
        const freshUser = await findUserById(conn, userId);
        if (!freshUser) throw new UnauthorizedError();
        const { accessToken, refreshToken } = await issueTokens(
            conn,
            freshUser,
            signToken,
        );

        await conn.commit();
        return {
            accessToken,
            refreshToken,
            user: toAuthenticatedUser(freshUser),
        };
    } catch (error) {
        await conn
            .rollback()
            .catch((rollbackError) =>
                console.error("Rollback failed:", rollbackError),
            );
        throw error;
    } finally {
        conn.release(); // always, or the pool runs out of connections
    }
}

export async function changePassword(
    pool: Pool,
    signToken: SignToken,
    userId: number,
    currentPassword: string,
    newPassword: string,
): Promise<LoginResult> {
    // 1. checks, outside the transaction
    const user = await findUserForLoginById(pool, userId);
    if (!user) throw new UnauthorizedError();
    await assertCurrentPassword(user, currentPassword);
    validateNewPassword(newPassword, currentPassword);

    // 2. hash before opening the transaction: argon2 is slow on purpose
    const newPasswordHash = await argon2.hash(newPassword);

    // 3. every write together
    return replacePasswordAndSessions(
        pool,
        signToken,
        user.id,
        newPasswordHash,
    );
}

function checkNewPassword(newPassword: string): void {
    const problems = findPasswordProblems(newPassword);
    if (problems.length > 0) {
        throw new WeakPasswordError(undefined, { details: problems });
    }
}

// The link of the email (invite or reset): no current password needed, the link proves who it is.
// Then the user is logged in, like after a login.
export async function setPasswordWithLink(
    pool: Pool,
    signToken: SignToken,
    rawToken: string,
    newPassword: string,
): Promise<LoginResult> {
    // 1. checks, outside the transaction. Unknown, used or expired: the same error.
    const tokenHash = hashToken(rawToken);
    const token = await findPasswordToken(pool, tokenHash);
    if (!token || token.usedAt !== null || token.expiresAt <= new Date()) {
        throw new InvalidPasswordTokenError();
    }
    checkNewPassword(newPassword);

    // 2. hash before opening the transaction: argon2 is slow on purpose
    const newPasswordHash = await argon2.hash(newPassword);

    // 3. use the link and change the password together. The link is used by the SQL update
    // itself: of two submits at the same time, only one passes, the other gets the error.
    return replacePasswordAndSessions(pool, signToken, token.userId, newPasswordHash, async (conn) => {
        const now = new Date();
        if (!(await consumePasswordToken(conn, tokenHash, now))) {
            throw new InvalidPasswordTokenError();
        }
        await invalidatePasswordTokensOfUser(conn, token.userId, now); // the other links die too
    });
}
