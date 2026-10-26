/** The numbers behind team logins, in one place. Plain constants, so client components can show them. */
/** A login lasts at most a day (NIST SP 800-63B-4 2.2.3, AAL2: reauthentication at most every 24 hours). */
export const SESSION_HOURS = 24;
/** And ends after an hour without a request (the same section: inactivity at most 1 hour). */
export const SESSION_IDLE_MINUTES = 60;
export const SETUP_LINK_HOURS = 48;
export const MIN_PASSWORD_LENGTH = 12;
/** Long passphrases are fine; this only keeps a pasted novel away from scrypt. */
export const MAX_PASSWORD_LENGTH = 256;
export const LOGIN_WINDOW_MINUTES = 15;
export const MAX_FAILURES_PER_ACCOUNT = 5;
/** Higher: a team behind one office address must not lock each other out. */
export const MAX_FAILURES_PER_ADDRESS = 20;
/** Forgot password: reset emails per typed email and per client address within LOGIN_WINDOW_MINUTES. */
export const MAX_RESET_REQUESTS_PER_EMAIL = 3;
export const MAX_RESET_REQUESTS_PER_ADDRESS = 10;
/** A link someone asked for on the login page is short lived. */
export const SELF_RESET_LINK_HOURS = 2;
/** Between a matching password and the code from the app. */
export const LOGIN_CODE_MINUTES = 5;
export const RECOVERY_CODE_COUNT = 10;
/** Wrong two-factor codes per member in CODE_WINDOW_HOURS: a stolen password still cannot guess its way past the app (10 a day, not 480). */
export const MAX_CODE_FAILURES_PER_DAY = 10;
export const CODE_WINDOW_HOURS = 24;
/** How long the link that confirms a new login email works. */
export const EMAIL_CHANGE_LINK_HOURS = 24;
/** An emailed login code: 6 digits, 10 minutes (NIST SP 800-63B-4 3.1.3.2), at most this many sent per member in LOGIN_WINDOW_MINUTES. */
export const EMAIL_CODE_MINUTES = 10;
export const MAX_EMAIL_CODES_PER_WINDOW = 3;
/** Setting two-factor up at the login takes longer than typing a code. */
export const LOGIN_SETUP_MINUTES = 15;
