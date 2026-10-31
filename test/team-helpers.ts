import { randomBytes } from "node:crypto";
import { DEFAULT_EMAIL_SETTINGS } from "../lib/mail/email-settings.ts";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TeamDeps } from "../lib/team/deps.ts";
import { createMember, type NewMember } from "../lib/team/members.ts";
import { hashPassword, type ScryptParams } from "../lib/team/password.ts";
import type { TeamMember } from "../lib/team/schema.ts";
import { createJsonFileTeamStore } from "../lib/team/storage/json-file.ts";
import type { TeamStore } from "../lib/team/store.ts";
import type { TwoFactorRule } from "../lib/team/two-factor-rule.ts";
import { createClock } from "./helpers.ts";

/** Cheap enough for many hashes per test; the stored hash carries it, so checks stay cheap too. */
export const FAST_SCRYPT: ScryptParams = { cost: 2 ** 10, blockSize: 8, parallelization: 1 };
export const SHARED_PASSWORD = "correct horse battery staple";
export const ORIGIN = "https://coding-assessment.example.test";
export const ADDRESS = "203.0.113.7";
/** SETTINGS_ENCRYPTION_KEY for the tests: seals two-factor keys. */
export const SECRET_KEY = randomBytes(32);
export const OWNER = { name: "Jordan Blake", email: "support@example.org", role: "owner", password: "owner passphrase one" } as const;
export const REVIEWER = { name: "Max Reviewer", email: "max@example.org", role: "reviewer", password: "reviewer passphrase two" } as const;

export interface TeamTestContext {
  readonly deps: TeamDeps;
  readonly store: TeamStore;
  readonly dataDir: string;
  readonly clock: ReturnType<typeof createClock>;
  readonly cleanup: () => Promise<void>;
}

interface TeamContextOptions {
  /** Share a folder with the app's own stores (DATA_DIR). */
  readonly dataDir?: string;
  readonly breakGlassPassword?: string | undefined;
  /** Where the test clock starts; the real time for logins a route handler checks with the real clock. */
  readonly start?: Date;
  /** Leave out SETTINGS_ENCRYPTION_KEY (two-factor cannot be turned on). */
  readonly withoutSecretKey?: boolean;
  /** "Require two-factor for everyone", kept in memory; missing: no rule at all. */
  readonly requireTwoFactor?: boolean;
}

/** The rule in memory, for tests. */
export function memoryRule(initial: boolean): TwoFactorRule {
  let value = initial;
  return { read: async () => value, write: async (next) => void (value = next) };
}

export async function createTeamContext(options: TeamContextOptions = {}): Promise<TeamTestContext> {
  const dataDir = options.dataDir ?? (await mkdtemp(join(tmpdir(), "team-test-")));
  const clock = createClock(options.start);
  const store = createJsonFileTeamStore(dataDir);
  const breakGlassPassword = "breakGlassPassword" in options ? options.breakGlassPassword : SHARED_PASSWORD;
  const deps: TeamDeps = {
    store,
    now: clock.now,
    breakGlassPassword,
    passwordParams: FAST_SCRYPT,
    ...(options.withoutSecretKey === true ? {} : { secretKey: SECRET_KEY }),
    ...(options.requireTwoFactor === undefined ? {} : { rule: memoryRule(options.requireTwoFactor) }),
  };
  return { deps, store, dataDir, clock, cleanup: () => rm(dataDir, { recursive: true, force: true }) };
}

/** A teammate who has already set their password. */
export async function addActiveMember(deps: TeamDeps, input: NewMember & { readonly password: string }): Promise<TeamMember> {
  const member = await createMember(deps, { name: input.name, email: input.email, role: input.role });
  const passwordHash = await hashPassword(input.password, FAST_SCRYPT);
  await deps.store.members.update(member.id, { passwordHash });
  return { ...member, passwordHash };
}

/** The token at the end of a setup link. */
export const tokenOfLink = (url: string): string => url.slice(url.lastIndexOf("/") + 1);

/** Email sending off for the login email change: it happens at once. */
export const MAIL_OFF = { isMailReady: false, origin: ORIGIN, look: DEFAULT_EMAIL_SETTINGS, send: async () => undefined } as const;
