/**
 * "Force delete": the invite and everything stored for it are gone for good: submission files,
 * recordings, answer clips, transcript, AI prompts, verdicts, decision and history. For duplicates, test rows
 * and data deletion requests. Files go first and the invite last, so a run that fails
 * half way leaves the invite to retry; Postgres cascades the related rows with the invite.
 */
import { ADMIN_MESSAGES, AdminError } from "../../admin/errors.ts";
import type { Invite } from "../../invite/schema.ts";
import type { Stores } from "../../storage/stores.ts";

export type ForceDeleteDeps = Pick<Stores, "invites" | "artifacts" | "recordings" | "media" | "transcripts" | "aiPrompts" | "verdicts" | "decisions" | "events">;

/** Deletes the candidate everywhere and returns what was deleted. Refuses an unknown or already removed candidate. */
export async function forceDelete(deps: ForceDeleteDeps, token: string): Promise<Invite> {
  const invite = await deps.invites.findByToken(token);
  if (invite === null) throw new AdminError(ADMIN_MESSAGES.notFound);
  await Promise.all([deps.recordings.deleteRecording(token), deps.media.deleteAll(token), deps.artifacts.deleteAll(token)]);
  await Promise.all([deps.transcripts.delete(token), deps.aiPrompts.delete(token)]);
  await Promise.all([deps.verdicts.deleteByToken?.(token), deps.decisions.deleteByToken?.(token), deps.events.deleteByToken?.(token)]);
  await deps.invites.delete(token);
  return invite;
}
