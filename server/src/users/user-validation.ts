import { Role, type NewUser } from './user-types';

// shared with the login route, so both check emails the same way
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateNewUser(user: NewUser): string[] {
    const problems: string[] = [];
    if (user.lastname.trim() === '') problems.push('lastname is required');
    if (user.firstname.trim() === '') problems.push('firstname is required');

    if (user.dateOfBirth === undefined)
        problems.push('dateOfBirth is required');

    if (user.email.trim() === '') {
        problems.push('email is required');
    } else if (!EMAIL_PATTERN.test(user.email.trim())) {
        problems.push('invalid email');
    }
    
    if (user.role !== undefined && !Object.values(Role).includes(user.role)) {
        problems.push('invalid role');
    }
    return problems;
}

