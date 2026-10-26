/**
 * Live activity for one candidate, server only: read live from the running workspace (cached a few
 * seconds per candidate, so open pages never cost more than one sandbox read each), or, after the
 * submit, built from what was stored: the commit log, the activity text and the AI prompts record.
 * Answers in words when there is nothing to read (a reset, a gone workspace); never throws for those.
 */
import { buildAiPromptsRecord } from "../ai-prompts/record.ts";
import type { AiSession } from "../ai-prompts/schema.ts";
import { hasStatus, type Invite, type InviteIn } from "../invite/schema.ts";
import { logError } from "../log.ts";
import { parseCommitLog } from "../review/commit-log.ts";
import { commitCount } from "../review/overview-stats.ts";
import type { Deps } from "../services/deps.ts";
import { ARTIFACT_NAMES, artifactKeyOf, type ArtifactName } from "../storage/artifact-store.ts";
import { WorkspaceGoneError } from "../workspace-gateway.ts";
import { createTtlCache } from "./cache.ts";
import { parseCapture } from "./parse.ts";
import type { CaptureAnswer, Stream } from "./schema.ts";
import { CAPTURE_MISSING_TEXT, CAPTURE_UNAVAILABLE_TEXT } from "./texts.ts";
import { buildCaptureView } from "./view.ts";

export type CaptureDeps = Pick<Deps, "workspaces" | "challenges" | "artifacts" | "aiPrompts" | "now">;

/** How long one read serves every page that asks for the same candidate. */
export const CAPTURE_TTL_MS = 5_000;
const MAX_CACHED = 200;
const cache = createTtlCache<CaptureAnswer>(CAPTURE_TTL_MS, MAX_CACHED);

const unavailable = (message: string): CaptureAnswer => ({ status: "unavailable", message });

/** The dated commit log (commits.txt) is stored for submissions from Oct 25, 2026 (midnight PT) on. */
export const COMMIT_LOG_SINCE_MS = Date.parse("2026-10-25T07:00:00.000Z");

async function liveCapture(deps: CaptureDeps, invite: Invite, sandboxId: string): Promise<CaptureAnswer> {
  try {
    const challenge = await deps.challenges.get(invite.challengeId);
    const read = await deps.workspaces.capture(sandboxId, challenge);
    const now = deps.now();
    const prompts: Stream<AiSession> = read.aiSessionsError === null ? { items: buildAiPromptsRecord(invite.token, read.aiSessions, now).sessions } : { missing: CAPTURE_MISSING_TEXT.promptsUnreadable };
    return { status: "ok", view: buildCaptureView({ ...parseCapture(read.text), prompts }, "live", now) };
  } catch (error: unknown) {
    if (error instanceof WorkspaceGoneError) return unavailable(CAPTURE_UNAVAILABLE_TEXT.gone);
    logError(`Live activity of sandbox ${sandboxId}`, error);
    return unavailable(CAPTURE_UNAVAILABLE_TEXT.failed);
  }
}

/** A stored text, or null when there is none or it cannot be read (logged). */
async function storedText(deps: CaptureDeps, token: string, name: ArtifactName): Promise<string | null> {
  try {
    return (await deps.artifacts.get(artifactKeyOf(token, name)))?.toString("utf8") ?? null;
  } catch (error: unknown) {
    logError(`Read ${name} for Live activity`, error);
    return null;
  }
}

async function storedCapture(deps: CaptureDeps, invite: InviteIn<"submitted">): Promise<CaptureAnswer> {
  if (invite.state.submission === null) return unavailable(CAPTURE_UNAVAILABLE_TEXT.nothingCollected);
  const [commitLog, activity, record] = await Promise.all([
    storedText(deps, invite.token, ARTIFACT_NAMES.commitLog),
    storedText(deps, invite.token, ARTIFACT_NAMES.activity),
    deps.aiPrompts.get(invite.token).catch((error: unknown) => {
      logError("Read AI prompts for Live activity", error);
      return null;
    }),
  ]);
  const parsed = activity === null ? null : parseCapture(activity);
  // Without the dated log the map cannot place the commits; the git log still counts them, as the Commits tile does.
  const gitLogCommits = commitLog === null ? commitCount(await storedText(deps, invite.token, ARTIFACT_NAMES.gitLog)) : null;
  const isBeforeLog = Date.parse(invite.state.submittedAt) < COMMIT_LOG_SINCE_MS;
  const inputs = {
    commits: commitLog === null ? { missing: CAPTURE_MISSING_TEXT.noCommitLog(isBeforeLog, gitLogCommits) } : { items: parseCommitLog(commitLog) ?? [] },
    edits: parsed?.edits ?? { missing: CAPTURE_MISSING_TEXT.storedBeforeCapture },
    commands: parsed?.commands ?? { missing: CAPTURE_MISSING_TEXT.storedBeforeCapture },
    prompts: record === null ? { missing: CAPTURE_MISSING_TEXT.noPromptsRecord } : { items: record.sessions },
  };
  return { status: "ok", view: buildCaptureView(inputs, "stored", new Date(invite.state.submittedAt)) };
}

/** What the panel shows for the candidate right now. A withdrawn candidate: what was stored, else one final line; their stopped workspace is never read. */
export function loadCapture(deps: CaptureDeps, invite: Invite): Promise<CaptureAnswer> {
  const nowMs = deps.now().getTime();
  if (hasStatus(invite, "submitted")) return cache.get(`stored:${invite.token}:${invite.version}`, nowMs, () => storedCapture(deps, invite));
  if (invite.withdrawn !== null) return Promise.resolve({ status: "unavailable", message: CAPTURE_UNAVAILABLE_TEXT.withdrawn, isFinal: true });
  if (hasStatus(invite, "resetting")) return Promise.resolve(unavailable(CAPTURE_UNAVAILABLE_TEXT.resetting));
  if (hasStatus(invite, "submitting")) return Promise.resolve(unavailable(CAPTURE_UNAVAILABLE_TEXT.submitting));
  if (!hasStatus(invite, "active")) return Promise.resolve(unavailable(CAPTURE_UNAVAILABLE_TEXT.notStarted));
  const { workspace } = invite.state;
  if (workspace === null) return Promise.resolve(unavailable(CAPTURE_UNAVAILABLE_TEXT.noWorkspace));
  return cache.get(`live:${invite.token}:${workspace.sandboxId}`, nowMs, () => liveCapture(deps, invite, workspace.sandboxId));
}
