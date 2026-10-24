/** Company board fixtures: one candidate per status on a local store with a fixed clock. */
import { type Board, boardOf } from "../lib/admin/board.ts";
import { extendDeadline, removeCandidate } from "../lib/admin/manage.ts";
import { hasStatus, type Invite } from "../lib/invite/schema.ts";
import { ALL_INVITE_STATUSES } from "../lib/invite/stage.ts";
import { walkthroughVersionOf } from "../lib/review/identity.ts";
import type { TranscriptRecord } from "../lib/transcription/record.ts";
import { bootAndEnter, type TestContext } from "./helpers.ts";
import { adminDepsOf, ORIGIN } from "./mail-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

/** Marks the walkthrough of a submitted invite as transcribed. */
export async function transcribe(ctx: TestContext, token: string): Promise<void> {
  const invite = await ctx.deps.invites.findByToken(token);
  if (invite === null || !hasStatus(invite, "submitted")) throw new Error("not submitted");
  const record = { token, walkthroughVersion: walkthroughVersionOf(invite), runId: "00000000-0000-4000-8000-000000000001", status: "ready" as const, startedAt: ctx.clock.now().toISOString(), finishedAt: null, error: null, model: "whisper-1", questions: [] };
  await ctx.transcripts.claim(record, () => true);
}

export interface EveryStatus {
  readonly board: Board;
  readonly invites: readonly Invite[];
  readonly records: readonly TranscriptRecord[];
  readonly tokens: Readonly<Record<"expired" | "transcribed" | "submitted" | "working" | "stale" | "fresh", string>>;
}

/** One candidate per status, then a week on: expired, transcribed, submitted (code only, its video missing), in progress, stale, fresh, removed. */
export async function boardWithEveryStatus(ctx: TestContext): Promise<EveryStatus> {
  const expired = await ctx.newInvite();
  ctx.clock.advance(HOUR_MS);
  const transcribed = await submittedInvite(ctx);
  await transcribe(ctx, transcribed);
  ctx.clock.advance(HOUR_MS);
  const submitted = await submittedInvite(ctx, 0);
  ctx.clock.advance(DAY_MS);
  const working = await ctx.newInvite();
  await bootAndEnter(ctx.deps, working.token);
  const stale = await ctx.newInvite();
  await extendDeadline(adminDepsOf(ctx, null), stale.token, { days: 5, reason: "Asked for time", notify: false }, ORIGIN);
  ctx.clock.advance(7 * DAY_MS);
  const fresh = await ctx.newInvite();
  const removed = await ctx.newInvite();
  await removeCandidate(adminDepsOf(ctx, null), removed.token);
  const [all, records] = await Promise.all([ctx.deps.invites.listByStatus(ALL_INVITE_STATUSES), ctx.transcripts.list()]);
  const invites = all.filter((invite) => invite.removedAt === null);
  return {
    board: boardOf(all, records, ctx.clock.now(), ORIGIN),
    invites,
    records,
    tokens: { expired: expired.token, transcribed, submitted, working: working.token, stale: stale.token, fresh: fresh.token },
  };
}
