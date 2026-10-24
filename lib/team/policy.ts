/** The numbers behind team logins, in one place. Plain constants, so client components can show them. */
export const SESSION_DAYS = 7;
export const SETUP_LINK_HOURS = 48;
export const MIN_PASSWORD_LENGTH = 12;
/** Long passphrases are fine; this only keeps a pasted novel away from scrypt. */
export const MAX_PASSWORD_LENGTH = 256;
export const LOGIN_WINDOW_MINUTES = 15;
export const MAX_FAILURES_PER_ACCOUNT = 5;
/** Higher: a team behind one office address must not lock each other out. */
export const MAX_FAILURES_PER_ADDRESS = 20;
