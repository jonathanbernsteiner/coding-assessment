/** Texts of Forgot password, the login's code step and two-factor (Security card, Team page). Errors live in lib/team/errors.ts. */
import { RECOVERY_CODE_COUNT, SELF_RESET_LINK_HOURS } from "../../lib/team/policy.ts";

export const FORGOT_TEXT = {
  link: "Forgot password?",
  title: "Reset your password",
  intro: "Enter the email you log in with. If it belongs to a teammate, we email a link to set a new password.",
  send: "Email me a link",
  sending: "Sending…",
  sent: (email: string) => `If ${email} belongs to a teammate, a link to set a new password is on its way. It works for ${SELF_RESET_LINK_HOURS} hours, once. Check spam if it does not arrive.`,
  mailOff: "Email is not set up here, so no link can be sent. Ask an owner of your team for a reset link: they find it under Settings, Team.",
  backToLogin: "Back to the login",
  /** The Password reset email's {{inviter}}: "… sent you a link to set a new password". */
  emailInviter: "A request on the login page",
} as const;

/** The login's tab titles ("Log in · Coding Assessment"), per step. */
export const LOGIN_TITLES = { password: "Log in", code: "Two-factor code", setup: "Set up two-factor", forgot: "Forgot password" } as const;

export const LOGIN_CODE_TEXT = {
  title: "Two-factor code",
  intro: "Enter the 6-digit code from your authenticator app. Lost your phone? Use one of your recovery codes.",
  introWithEmail: "Enter the 6-digit code from your authenticator app. Phone not at hand? Get a code by email, or use one of your recovery codes.",
  code: "Code",
  verify: "Verify",
  verifying: "Checking…",
  startOver: "Start over",
  emailMe: "Email me a code",
  emailing: "Sending…",
  emailSent: "A code is on its way to your email. It works for 10 minutes, once.",
  emailLimit: "A code went out a moment ago. Check your inbox, or wait 15 minutes for a new one.",
  emailUnavailable: "This login can't get a code by email. Use the app or a recovery code.",
} as const;

/** The login's set-up step while two-factor is required for everyone. */
export const LOGIN_SETUP_TEXT = {
  title: "Set up two-factor",
  intro: "Your team requires two-factor authentication. Scan the QR code with an authenticator app (Microsoft Authenticator, Google Authenticator, 1Password), or type the key, then enter the 6-digit code it shows.",
  codesIntro: "Two-factor is on. Each recovery code logs you in once if you lose your phone. Save them somewhere safe, like your password manager: this is the only time they are shown.",
  continue: "I saved them, continue",
  continuing: "Logging in…",
} as const;

export const TWO_FACTOR_TEXT = {
  row: "Two-factor authentication",
  on: "On",
  off: "Off",
  codesLeft: (count: number) => `${count} recovery ${count === 1 ? "code" : "codes"} left`,
  /** Said under the Security rows, in words. */
  unavailable: "Two-factor is unavailable: the server's encryption key is not set up.",
  setUpTitle: "Set up two-factor authentication",
  setUpText: "Scan the QR code with an authenticator app (Microsoft Authenticator, Google Authenticator, 1Password), or type the setup key. Then enter your password and the 6-digit code the app shows.",
  qrLabel: "QR code for your authenticator app",
  setupKey: "Setup key",
  copyKey: "Copy key",
  copied: "Copied",
  code: "6-digit code",
  turnOn: "Turn on",
  turningOn: "Checking…",
  starting: "Preparing…",
  codesTitle: "Save your recovery codes",
  codesText: `Each code logs you in once if you lose your phone. Keep them somewhere safe, like your password manager: this is the only time they are shown. Your other logins ended.`,
  copyCodes: "Copy codes",
  savedCodes: "I saved them",
  manageTitle: "Two-factor authentication",
  manageText: "Two-factor is on: every login asks for a code from your app.",
  newCodes: "New recovery codes",
  newCodesText: `Enter your password. The ${RECOVERY_CODE_COUNT} new codes replace the old ones.`,
  turnOff: "Turn off",
  turnOffText: "Enter your password. Logins then ask for your password only.",
  password: "Current password",
  turnedOn: "Two-factor is on.",
  turnedOff: "Two-factor is off.",
  cancel: "Cancel",
  close: "Done",
  /** Settings > Team, an owner's row action. */
  reset: "Reset two-factor",
  resetTitle: (name: string) => `Reset two-factor for ${name}?`,
  resetText: "Their authenticator app and recovery codes stop working and they are logged out. They log in with their password alone and can set two-factor up again.",
  resetDone: (name: string) => `Two-factor for ${name} was reset.`,
  badge: "2FA",
  machine: "exempt: automation",
  machineTitle: "A machine account for the automated test runs: it cannot type codes, so the two-factor rule does not apply to it. Set only by pnpm team:qa-bot.",
  badgeTitle: "Two-factor authentication is on",
} as const;

export const EMAIL_CHANGE_TEXT = {
  title: "Confirm your new login email",
  intro: (email: string) => `Confirm to log in with ${email} from now on. Every login you have open ends; then log in with the new email.`,
  confirm: "Confirm new email",
  confirming: "Confirming…",
  doneTitle: "Your login email changed",
  done: (email: string) => `Log in with ${email} from now on.`,
  goneTitle: "This link no longer works",
  gone: "It was already used, it expired after 24 hours, or a newer change or a new password replaced it. Change the email again under Settings, Individual.",
  toLogin: "Go to the login",
  /** The Profile card's line after Save. */
  pending: (email: string) => `Check ${email}: the change happens once you open the link we sent there. Until then you log in with your current email.`,
  changed: "Profile saved. Your other logins ended.",
} as const;

/** Settings > Team: "Require two-factor for everyone". */
export const RULE_TEXT = {
  label: "Require two-factor for everyone",
  on: "On. Machine accounts are exempt.",
  off: "Off. Each teammate chooses under Individual.",
  unavailable: "Unavailable: the server's encryption key is not set up.",
  turnOn: "Require it",
  turnOff: "Turn off",
  onTitle: "Require two-factor for everyone?",
  onText: "Teammates without two-factor are logged out now and set it up at their next login. Machine accounts (the QA bot) are exempt.",
  offTitle: "Stop requiring two-factor?",
  offText: "Enter your password. Teammates keep their two-factor, but new logins no longer need it.",
  password: "Your password",
  turnedOn: (count: number) => `Two-factor is now required. ${count === 0 ? "Everyone already has it." : `${count} ${count === 1 ? "teammate was" : "teammates were"} logged out to set it up.`}`,
  turnedOff: "Two-factor is no longer required.",
  cancel: "Cancel",
} as const;
