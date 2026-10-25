/** The login pages' paths. Plain constants with no imports, so client components take them without pulling server code (node:crypto) into the browser. */
export const LOGIN_PATH = "/r/login";
export const FORGOT_PASSWORD_PATH = "/r/login/forgot";
/** The link that confirms a new login email (lib/team/email-change.ts): a bare page like the login. */
export const EMAIL_CHANGE_PATH = "/r/email";
