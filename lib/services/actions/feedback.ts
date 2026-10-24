import type { AdminDeps } from "../../admin/deps.ts";
import { ADMIN_MESSAGES, AdminError } from "../../admin/errors.ts";
import { requireListedInvite, updateInvite, withVersion } from "../../admin/update.ts";
import { type CandidateFeedback, hasStatus, type InviteIn } from "../../invite/schema.ts";
import { logError } from "../../log.ts";
import type { ArtifactStore } from "../../storage/artifact-store.ts";
import { tokenHint } from "../common.ts";

export interface FeedbackAnswer {
  readonly question: string;
  readonly transcript: string;
}

export interface FeedbackInput {
  readonly name: string;
  readonly challengeTitle: string;
  /** NOTES.md as submitted; null when none was collected. */
  readonly notes: string | null;
  readonly answers: readonly FeedbackAnswer[];
}

export interface FeedbackDraft {
  readonly strengths: string;
  readonly areasOfGrowth: string;
}

/** The seam to the model that drafts; tests pass a fake. */
export interface FeedbackGenerator {
  readonly modelId: string;
  /** One call. Throws when the model cannot be reached or answers nonsense. */
  generate(input: FeedbackInput): Promise<FeedbackDraft>;
}

export type FeedbackDeps = Pick<AdminDeps, "invites" | "challenges" | "transcripts" | "now"> & {
  readonly artifacts: Pick<ArtifactStore, "get">;
  readonly generator: FeedbackGenerator;
};

async function feedbackInputOf(deps: FeedbackDeps, invite: InviteIn<"submitted">): Promise<FeedbackInput> {
  const [challenge, record, notes] = await Promise.all([
    deps.challenges.get(invite.challengeId),
    deps.transcripts.get(invite.token),
    invite.state.submission?.notes === null || invite.state.submission === null ? null : deps.artifacts.get(invite.state.submission.notes.key),
  ]);
  const answers = (record?.status === "ready" ? record.questions : [])
    .filter((answer) => answer.status === "transcribed" && answer.text.trim() !== "")
    .map((answer) => ({ question: challenge.questions[answer.question - 1]?.text ?? `Question ${answer.question}`, transcript: answer.text }));
  return { name: invite.name, challengeTitle: challenge.title, notes: notes?.toString("utf8") ?? null, answers };
}

/** The stored feedback, or a fresh draft when there is none or `regenerate` asks for one. Refuses before the submit. */
export async function generateFeedback(deps: FeedbackDeps, token: string, regenerate: boolean): Promise<CandidateFeedback> {
  const invite = await requireListedInvite(deps, token);
  if (!hasStatus(invite, "submitted")) throw new AdminError(ADMIN_MESSAGES.feedbackNotSubmitted);
  if (invite.feedback !== null && !regenerate) return invite.feedback;
  const draft = await deps.generator.generate(await feedbackInputOf(deps, invite)).catch((error: unknown) => {
    logError(`Generate feedback for invite ${tokenHint(token)}`, error);
    throw new AdminError(ADMIN_MESSAGES.feedbackFailed);
  });
  const feedback: CandidateFeedback = { ...draft, generatedAt: deps.now().toISOString(), model: deps.generator.modelId };
  await updateInvite(deps, token, (current) => withVersion(current, { feedback }));
  return feedback;
}
