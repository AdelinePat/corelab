import { PASSWORD_MIN_LENGTH } from './auth-constants';

// one rule = a test and the message given when the password fails it
type PasswordRule = { test: (password: string) => boolean; message: string };

// \p{Lu} / \p{Ll}: any upper / lower case letter, accents included (É, ç...)
const PASSWORD_RULES: PasswordRule[] = [
    {
        test: (p) => [...p].length >= PASSWORD_MIN_LENGTH, // counts characters, not bytes
        message: `at least ${PASSWORD_MIN_LENGTH} characters`,
    },
    { test: (p) => /\p{Lu}/u.test(p), message: 'at least one uppercase letter' },
    { test: (p) => /\p{Ll}/u.test(p), message: 'at least one lowercase letter' },
    { test: (p) => /\p{N}/u.test(p), message: 'at least one digit' },
    {
        test: (p) => /[^\p{L}\p{N}]/u.test(p), // anything that is not a letter or a digit
        message: 'at least one special character',
    },
];

// every rule the password breaks, empty when the password is strong enough
export function findPasswordProblems(password: string): string[] {
    return PASSWORD_RULES.filter((rule) => !rule.test(password)).map(
        (rule) => rule.message,
    );
}
