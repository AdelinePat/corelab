import type { User } from '../users/user-types';
import type { Role } from '../users/user-types';

export type LoginResult = {
    token: string;
    user: User & { mustChangePassword: boolean };
};

export type TokenPayload = { sub: string; role: Role };