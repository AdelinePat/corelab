export const ACCESS_TOKEN_TTL = "15m";
export const REFRESH_COOKIE_NAME = "refreshToken";
export const REFRESH_COOKIE_MAX_AGE_S = 7 * 24 * 60 * 60;
export const REFRESH_TOKEN_TTL_MS = REFRESH_COOKIE_MAX_AGE_S * 1000; // TODO choose refresh token time to live, for now 7 days
export const PASSWORD_MAX_LENGTH = 1024;
export const PASSWORD_MIN_LENGTH = 12;
export const EMAIL_MAX_LENGTH = 255; // users.email is a VARCHAR(255)


// one-time links to choose a password
export const INVITE_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // a new user has a week to open the email
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // a reset link is short-lived: 1 hour
export const SET_PASSWORD_PATH = "/set-password"; // the page of the client that reads the link
