import type { AdminDeps } from "../lib/admin/deps.ts";
import type { Mailer, MailMessage } from "../lib/mail/mailer.ts";
import { createJsonFileSettingsRepository } from "../lib/settings/json-file-repository.ts";
import type { TestContext } from "./helpers.ts";

/** The mock mailer: keeps every message; each send() takes the next failure entry (an Error to throw). */
export function createMemoryMailer(failures: readonly (Error | undefined)[] = []) {
  const sent: MailMessage[] = [];
  let calls = 0;
  const mailer: Mailer = {
    async send(message) {
      const failure = failures[calls];
      calls += 1;
      if (failure) throw failure;
      sent.push(message);
      return { id: `mail-${sent.length}` };
    },
  };
  return { mailer, sent };
}

/** The company side's deps on a test context's stores (settings in its data folder), fake sandbox gateway and clock. */
export function adminDepsOf(ctx: TestContext, mailer: Mailer | null): AdminDeps {
  return { invites: ctx.deps.invites, challenges: ctx.deps.challenges, roles: ctx.roles, transcripts: ctx.transcripts, mailer, settings: createJsonFileSettingsRepository(ctx.dataDir), now: ctx.deps.now };
}

export const ORIGIN = "https://coding-assessment.example.test";
