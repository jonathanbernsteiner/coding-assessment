/** The six month retention delete against real Storage: chunks and clips go, the walkthrough is marked. */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { hasStatus } from "../../lib/invite/schema.ts";
import { deleteExpiredRecordings } from "../../lib/services/retention.ts";
import type { TestContext } from "../helpers.ts";
import { submittedInvite } from "../transcription-helpers.ts";
import { createSupabaseTestContext } from "./context.ts";

const DAY_MS = 86_400_000;
const SEVEN_MONTHS_MS = 214 * DAY_MS;

describe("recording retention on Supabase", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  it("deletes the video of walkthroughs older than six months and keeps younger ones", async () => {
    ctx = await createSupabaseTestContext();
    const token = await submittedInvite(ctx);
    const source = join(ctx.dataDir, "clip.mp4");
    await writeFile(source, "clip");
    await ctx.deps.recordings.putChunk(token, { take: 1, track: "screen", seq: 0 }, Buffer.from("chunk"));
    const clip = await ctx.deps.media.putFile(token, "q1-screen.mp4", source);

    expect((await deleteExpiredRecordings(ctx.deps)).deleted).toBe(0);
    expect(await ctx.deps.recordings.listChunks(token)).toHaveLength(1);

    ctx.clock.advance(SEVEN_MONTHS_MS);
    const result = await deleteExpiredRecordings(ctx.deps);
    expect(result.failed).toBe(0);
    expect(result.deleted).toBeGreaterThanOrEqual(1);
    expect(await ctx.deps.recordings.listChunks(token)).toEqual([]);
    expect(await ctx.deps.media.size(clip.key)).toBeNull();
    const invite = await ctx.deps.invites.findByToken(token);
    expect(invite !== null && hasStatus(invite, "submitted") ? invite.state.walkthrough?.recordingDeletedAt : null).not.toBeNull();
  });
});
