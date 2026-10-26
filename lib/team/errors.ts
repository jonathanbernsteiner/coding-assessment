import { LOGIN_WINDOW_MINUTES } from "./policy.ts";

/** Texts the login, setup and Team pages show. Internal details go to the server log only. */
export const TEAM_MESSAGES = {
  /** One answer for an unknown email, a wrong password and a teammate who has not set one, so none can be told apart. */
  loginFailed: "Wrong email or password.",
  loginEmptyEmail: "Enter your email.",
  loginEmptyPassword: "Enter your password.",
  codeEmpty: "Enter the code from your authenticator app, or a recovery code.",
  rateLimited: `Too many attempts. Wait ${LOGIN_WINDOW_MINUTES} minutes and try again.`,
  linkInvalid: "This link no longer works. It was already used, it expired, or a newer one replaced it. Ask an owner of your team for a new one.",
  ownersOnly: "Only owners can change the team.",
  notYourself: "You can't remove yourself or change your own role. Ask another owner.",
  lastOwner: "The team needs at least one owner. Make someone else an owner first.",
  duplicate: (email: string) => `${email} is already on the team.`,
  notFound: "This teammate no longer exists. Reload the page.",
  notPending: "This invitation was already accepted; the teammate is a member now.",
  wrongPassword: "That is not your current password.",
  ownPasswordLink: "Change your own password under Settings, Individual: it asks for your current one.",
  samePassword: "The new password is the one you have now. Choose a different one.",
  emailNeedsPassword: "Enter your current password to change the email you log in with.",
  ownLoginOnly: "Log in with your own email and password to change this.",
  mailFailed: "The email could not be sent. Send the link yourself instead.",
  loggedOut: "Your session ended. Reload the page and log in again.",
  unexpected: "Something went wrong on our side. Please try again.",
  wrongCode: "That code doesn't match. Use the newest code from your authenticator app, or a recovery code.",
  codeExpired: "This login took too long. Enter your email and password again.",
  codeLocked: "Too many wrong codes for this account today. Try again tomorrow, or ask an owner to reset your two-factor.",
  twoFactorUnavailable: "Two-factor can't be turned on here yet: the server has no SETTINGS_ENCRYPTION_KEY. Ask the person who runs the app.",
  twoFactorAlreadyOn: "Two-factor is already on. Turn it off first to set up a new app.",
  twoFactorNotStarted: "Start again: the setup expired or was finished in another tab.",
  twoFactorOff: "Two-factor is off for this account.",
  ruleNeedsKey: "Two-factor can't be required here yet: the server has no SETTINGS_ENCRYPTION_KEY, so nobody could set it up and log in.",
  ruleOwnFirst: "Turn on your own two-factor first (Settings, Individual), then require it for everyone.",
  twoFactorRequired: "Two-factor is required for everyone on this team, so it can't be turned off. To move to a new phone, ask an owner to reset it; you set it up again at your next login.",
  setupNotDone: "Set up two-factor first: scan the code and enter the 6 digits.",
  emailCodeLimit: "A code went out a moment ago. Check your inbox, or wait 15 minutes for a new one.",
  enrolCode: "That code doesn't match. Type the 6 digits your app shows now; if it keeps failing, check the time on your phone.",
} as const;

/** An error whose message is safe to show on the team pages. */
export class TeamError extends Error {
  name = "TeamError";
}
