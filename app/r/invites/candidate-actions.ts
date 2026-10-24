"use server";

import { ADMIN_MESSAGES } from "../../../lib/admin/errors.ts";
import { detailsFormSchema, firstIssue, reopenFormSchema, tokenListSchema, uploadFormSchema, withdrawFormSchema } from "../../../lib/admin/forms.ts";
import type { NewInviteEvent } from "../../../lib/history/events.ts";
import { appendQuietly } from "../../../lib/history/logging.ts";
import { formatDeadline } from "../../../lib/invite/deadline.ts";
import { createOpenAiClient } from "../../../lib/model-access/openai.ts";
import { bulkUpload, inviteUploaded } from "../../../lib/services/actions/bulk-upload.ts";
import { updateCandidateDetails } from "../../../lib/services/actions/candidate-details.ts";
import { generateFeedback } from "../../../lib/services/actions/feedback.ts";
import { createOpenAiFeedbackGenerator } from "../../../lib/services/actions/feedback-generator.ts";
import { forceDelete } from "../../../lib/services/actions/force-delete.ts";
import { remindAll } from "../../../lib/services/actions/remind-all.ts";
import { reopenWalkthrough } from "../../../lib/services/actions/reopen-walkthrough.ts";
import { markWithdrawn } from "../../../lib/services/actions/withdraw.ts";
import { createStores } from "../../../lib/storage/stores.ts";
import { DEFAULT_SUMMARY_MODEL } from "../../../lib/transcription/models.ts";
import { type AdminResult, failure, guarded, originOf, tokenOf } from "./guarded.ts";

export type ReopenResult = { readonly ok: true; readonly name: string; readonly until: string; readonly isNotified: boolean } | { readonly ok: false; readonly message: string };
export type DetailsResult = { readonly ok: true; readonly isEmailChanged: boolean } | { readonly ok: false; readonly message: string };
export type RemindResult = { readonly ok: true; readonly sent: number; readonly failed: number } | { readonly ok: false; readonly message: string };
export type UploadResult = { readonly ok: true; readonly added: number; readonly skipped: readonly string[]; readonly problems: readonly string[] } | { readonly ok: false; readonly message: string };
export type InviteAllResult = { readonly ok: true; readonly invited: number; readonly emailed: number } | { readonly ok: false; readonly message: string };
export type FeedbackResult = { readonly ok: true; readonly strengths: string; readonly areasOfGrowth: string } | { readonly ok: false; readonly message: string };

/** Re-record walkthrough and Request missing video: reopens the video step for `days` days, with the email when asked. */
export async function reopenAction(rawToken: unknown, input: unknown): Promise<ReopenResult> {
  const token = tokenOf(rawToken);
  if (token === null) return failure(ADMIN_MESSAGES.notFound);
  const form = reopenFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guarded("Reopen walkthrough", async (context) => {
    const { invite, until, isNotified } = await reopenWalkthrough(context.deps, token, form.data, await originOf(context));
    return { ok: true, name: invite.name, until: formatDeadline(until), isNotified } as const;
  });
}

export async function withdrawAction(rawToken: unknown, input: unknown): Promise<AdminResult> {
  const token = tokenOf(rawToken);
  if (token === null) return failure(ADMIN_MESSAGES.notFound);
  const form = withdrawFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guarded("Mark as withdrawn", async (context) => {
    const invite = await markWithdrawn(context.deps, token, form.data.reason);
    return { ok: true, message: invite.name } as const;
  });
}

/** Deletes the candidate everywhere; the message carries the name for the toast. */
export async function forceDeleteAction(rawToken: unknown): Promise<AdminResult> {
  const token = tokenOf(rawToken);
  if (token === null) return failure(ADMIN_MESSAGES.notFound);
  return guarded("Force delete", async (context) => {
    const invite = await forceDelete(createStores(context.config.storage), token);
    return { ok: true, message: invite.name } as const;
  });
}

const remindedEvent = (token: string, at: string, actor: NewInviteEvent["actor"]): NewInviteEvent => ({ token, type: "reminded", key: `reminded:${at}`, at, actor });

/** Remind all: the invitation again to every ticked candidate; a failed one does not stop the rest. */
export async function remindAllAction(rawTokens: unknown): Promise<RemindResult> {
  const tokens = tokenListSchema.safeParse(rawTokens);
  if (!tokens.success) return failure(ADMIN_MESSAGES.notFound);
  return guarded("Remind all", async (context) => {
    const outcome = await remindAll(context.deps, tokens.data, await originOf(context));
    const at = context.deps.now().toISOString();
    const reviewer = await currentReviewerOf(context);
    await appendQuietly(context.events, tokens.data.filter((token) => !outcome.failedTokens.includes(token)).map((token) => remindedEvent(token, at, reviewer)));
    return { ok: true, sent: outcome.sent, failed: outcome.failed } as const;
  });
}

/** The actor the context was built for is not kept on it; the history hook knows them, this event names them the same way. */
async function currentReviewerOf(_context: unknown): Promise<NewInviteEvent["actor"]> {
  const { currentReviewer } = await import("../../../lib/server/current-reviewer.ts");
  return currentReviewer();
}

export async function bulkUploadAction(input: unknown): Promise<UploadResult> {
  const form = uploadFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guarded("Upload candidates", async (context) => {
    const outcome = await bulkUpload(context.deps, form.data);
    return { ok: true, added: outcome.added.length, skipped: outcome.skipped, problems: outcome.problems } as const;
  });
}

/** Invite all, or one row's Send invitation: uploaded candidates become Invited and get the email. */
export async function inviteUploadedAction(rawTokens: unknown): Promise<InviteAllResult> {
  const tokens = tokenListSchema.safeParse(rawTokens);
  if (!tokens.success) return failure(ADMIN_MESSAGES.notFound);
  return guarded("Invite uploaded candidates", async (context) => {
    const outcome = await inviteUploaded(context.deps, tokens.data, await originOf(context));
    return { ok: true, ...outcome } as const;
  });
}

export async function updateDetailsAction(rawToken: unknown, input: unknown): Promise<DetailsResult> {
  const token = tokenOf(rawToken);
  if (token === null) return failure(ADMIN_MESSAGES.notFound);
  const form = detailsFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guarded("Candidate details", async (context) => {
    const { isEmailChanged } = await updateCandidateDetails(context.deps, token, form.data);
    return { ok: true, isEmailChanged } as const;
  });
}

/** Generate feedback: the stored draft, or a fresh one through OpenAI when there is none or `regenerate` asks for it. */
export async function generateFeedbackAction(rawToken: unknown, regenerate: unknown): Promise<FeedbackResult> {
  const token = tokenOf(rawToken);
  if (token === null) return failure(ADMIN_MESSAGES.notFound);
  return guarded("Generate feedback", async (context) => {
    const { artifacts } = createStores(context.config.storage);
    const generator = createOpenAiFeedbackGenerator(() => createOpenAiClient(), DEFAULT_SUMMARY_MODEL);
    const feedback = await generateFeedback({ ...context.deps, artifacts, generator }, token, regenerate === true);
    return { ok: true, strengths: feedback.strengths, areasOfGrowth: feedback.areasOfGrowth } as const;
  });
}
