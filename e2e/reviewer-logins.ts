/**
 * Who the automated runs log in to the reviewer pages as: the QA bot teammate (QA_BOT_EMAIL and
 * QA_BOT_PASSWORD, made by `pnpm team:qa-bot`) first, then the shared REVIEWER_PASSWORD, which works
 * only while no owner has a password of their own (lib/team/break-glass.ts). Read from the env, validated.
 */
import { z } from "zod";

export interface ReviewerLogin {
  /** Null: the shared password, with the email left empty. */
  readonly email: string | null;
  readonly password: string;
  /** For logs and notes; never the password. */
  readonly label: string;
  /** The name verdicts and the history show for this login. */
  readonly displayName: string;
}

/** The QA bot's teammate entry (role reviewer); scripts/team-qa-bot.ts creates it. */
export const QA_BOT = { name: "Coding Assessment QA Bot", email: "qa-bot@example.org", role: "reviewer" } as const;
export const QA_BOT_ENV = { email: "QA_BOT_EMAIL", password: "QA_BOT_PASSWORD" } as const;
/** What verdicts and the history call the shared password (lib/history/actor.ts SHARED_REVIEWER). */
export const SHARED_DISPLAY_NAME = "Reviewer";
/** The app's own minimum (lib/team/policy.ts and lib/config.ts both ask for 12). */
const MIN_PASSWORD_LENGTH = 12;

const blankAsMissing = (value: unknown) => (value === "" ? undefined : value);
const envSchema = z.object({
  QA_BOT_EMAIL: z.preprocess(blankAsMissing, z.email().optional()),
  QA_BOT_PASSWORD: z.preprocess(blankAsMissing, z.string().min(MIN_PASSWORD_LENGTH).optional()),
  QA_BOT_NAME: z.preprocess(blankAsMissing, z.string().min(1).optional()),
  REVIEWER_PASSWORD: z.preprocess(blankAsMissing, z.string().min(MIN_PASSWORD_LENGTH).optional()),
});

export const sharedLogin = (password: string): ReviewerLogin => ({ email: null, password, label: "shared password", displayName: SHARED_DISPLAY_NAME });

function botLogin(email: string, password: string, name: string): ReviewerLogin {
  return { email, password, label: `QA bot ${email}`, displayName: name };
}

/** The logins to try, in order. Throws when there is none, or when only half of the bot's pair is set. */
export function reviewerLogins(env: Readonly<Record<string, string | undefined>> = process.env): readonly ReviewerLogin[] {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) throw new Error(`Reviewer login env: ${parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")}`);
  const { QA_BOT_EMAIL: email, QA_BOT_PASSWORD: password, QA_BOT_NAME: name, REVIEWER_PASSWORD: shared } = parsed.data;
  if ((email === undefined) !== (password === undefined)) throw new Error(`Set both ${QA_BOT_ENV.email} and ${QA_BOT_ENV.password}, or neither`);
  const logins = [
    ...(email !== undefined && password !== undefined ? [botLogin(email, password, name ?? QA_BOT.name)] : []),
    ...(shared !== undefined ? [sharedLogin(shared)] : []),
  ];
  if (logins.length === 0) throw new Error(`No reviewer login: run pnpm team:qa-bot (${QA_BOT_ENV.email}, ${QA_BOT_ENV.password}) or set REVIEWER_PASSWORD in .env.local`);
  return logins;
}
