import { LOGIN_WINDOW_MINUTES } from "./policy.ts";

/** Texts the login, setup and Team pages show. Internal details go to the server log only. */
export const TEAM_MESSAGES = {
  /** One answer for an unknown email, a wrong password and a teammate who has not set one, so none can be told apart. */
  loginFailed: "Wrong email or password.",
  rateLimited: `Too many attempts. Wait ${LOGIN_WINDOW_MINUTES} minutes and try again.`,
  linkInvalid: "This link no longer works. It was already used, it expired, or a newer one replaced it. Ask an owner of your team for a new one.",
  ownersOnly: "Only owners can change the team.",
  notYourself: "You can't remove yourself or change your own role. Ask another owner.",
  lastOwner: "The team needs at least one owner. Make someone else an owner first.",
  duplicate: (email: string) => `${email} is already on the team.`,
  notFound: "This teammate no longer exists. Reload the page.",
  notPending: "This invitation was already accepted; the teammate is a member now.",
  wrongPassword: "That is not your current password.",
  ownLoginOnly: "Log in with your own email and password to change this.",
  mailFailed: "The email could not be sent. Send the link yourself instead.",
  loggedOut: "Your session ended. Reload the page and log in again.",
  unexpected: "Something went wrong on our side. Please try again.",
} as const;

/** An error whose message is safe to show on the team pages. */
export class TeamError extends Error {
  name = "TeamError";
}
