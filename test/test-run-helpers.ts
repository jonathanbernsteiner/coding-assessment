/** A test run (or candidate invite) with everything stored for it, and a probe of what is still there. */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { hasStatus } from "../lib/invite/schema.ts";
import { walkthroughVersionOf } from "../lib/review/identity.ts";
import { submitAssessment } from "../lib/services/submit.ts";
import type { TestRunCleanupDeps } from "../lib/services/test-runs.ts";
import { bootAndEnter, type TestContext } from "./helpers.ts";

const CHUNK = { take: 1, track: "screen", seq: 0 } as const;
const CLIP = "q1-screen.mp4";
const RUN_ID = "00000000-0000-4000-8000-000000000001";

export const EVERYTHING_STORED = { invite: true, tarball: true, chunks: 1, clip: true, transcript: true } as const;
export const NOTHING_STORED = { invite: false, tarball: false, chunks: 0, clip: false, transcript: false } as const;

/** The cleanup's stores: the context's own, with its clock. */
export const cleanupDepsOf = (ctx: TestContext): TestRunCleanupDeps => ({ ...ctx.deps, transcripts: ctx.transcripts });

/** Boots, enters and submits (a submission tarball), then stores a recording chunk, a clip and a transcript. */
export async function finishedRun(ctx: TestContext, token: string): Promise<void> {
  await bootAndEnter(ctx.deps, token);
  await submitAssessment(ctx.deps, token, "candidate");
  await ctx.deps.recordings.putChunk(token, CHUNK, Buffer.from("video bytes"));
  const clipSource = join(ctx.dataDir, `${token}-clip.mp4`);
  await writeFile(clipSource, "clip bytes");
  await ctx.deps.media.putFile(token, CLIP, clipSource);
  const invite = await ctx.deps.invites.findByToken(token);
  if (invite === null || !hasStatus(invite, "submitted")) throw new Error("not submitted");
  const record = { token, walkthroughVersion: walkthroughVersionOf(invite), runId: RUN_ID, status: "ready" as const, startedAt: ctx.clock.now().toISOString(), finishedAt: null, error: null, model: "whisper-1", questions: [] };
  await ctx.transcripts.claim(record, () => true);
}

/** What is still stored for the invite. The tarball key is `<token>/repo.tar.gz` whether or not the invite is left. */
export async function storedFor(ctx: TestContext, token: string) {
  return {
    invite: (await ctx.deps.invites.findByToken(token)) !== null,
    tarball: (await ctx.deps.artifacts.get(`${token}/repo.tar.gz`)) !== null,
    chunks: (await ctx.deps.recordings.listChunks(token)).length,
    clip: (await ctx.deps.media.size(`${token}/${CLIP}`)) !== null,
    transcript: (await ctx.transcripts.get(token)) !== null,
  };
}
