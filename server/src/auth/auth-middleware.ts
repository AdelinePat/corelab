import { Role } from '../users/user-types';
import RamError from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';
import type { TokenPayload } from './auth-types';
import type { FastifyRequest } from 'fastify';
import { PasswordChangeRequiredError } from './auth-error';

declare module '@fastify/jwt' {
    interface FastifyJWT {
        payload: TokenPayload; // what you give to app.jwt.sign(...)
        user: TokenPayload & { iat: number; exp: number }; // what request.user holds after verify
    }
}

export async function authenticate(request: FastifyRequest): Promise<void> {
    try {
        await request.jwtVerify();
    } catch (err) {
        throw new RamError(ErrorCode.Unauthorized, 'Invalid or missing token', {
            cause: err,
        });
    }
}

export function requireRole(...allowedRoles: Role[]) {
    return async (request: FastifyRequest): Promise<void> => {
        if (!allowedRoles.includes(request.user.role)) {
            throw new RamError(ErrorCode.Forbidden, 'Forbidden');
        }
    };
}

export async function requirePasswordChanged(
    request: FastifyRequest,
): Promise<void> {
    if (request.user.mustChangePassword) {
        throw new PasswordChangeRequiredError();
    }
}
