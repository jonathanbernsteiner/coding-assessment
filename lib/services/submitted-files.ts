import type { InviteIn } from "../invite/schema.ts";
import { errorMessage, logWarning } from "../log.ts";
import { type SubmittedFile, submittedFiles, UnreadableArchiveError } from "../submission/files.ts";
import { ARCHIVE_TEXT } from "../submission/texts.ts";
import { tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";

/**
 * The submitted repo as stored: its files, none (nothing was collected at submit), or unreadable
 * with the reason in words (the stored archive is missing, not an archive, or damaged).
 */
export type SubmittedRepo =
  | { readonly kind: "files"; readonly files: readonly SubmittedFile[] }
  | { readonly kind: "none" }
  | { readonly kind: "unreadable"; readonly reason: string };

const reasonOf = (error: unknown): string => (error instanceof UnreadableArchiveError ? ARCHIVE_TEXT.notArchive(error.message) : ARCHIVE_TEXT.damaged(errorMessage(error)));

/**
 * Reads the stored tarball for the record page's viewer and the review's Code tab. A stored blob that
 * is no archive ("incorrect header check") is a warning with its shape, never a crash.
 */
export async function loadSubmittedRepo(deps: Pick<Deps, "artifacts">, invite: InviteIn<"submitted">): Promise<SubmittedRepo> {
  const key = invite.state.submission?.tarball.key;
  if (key === undefined) return { kind: "none" };
  const unreadable = (reason: string, error: unknown): SubmittedRepo => {
    // The reason already says what an unreadable archive is; only an unexpected error adds its message.
    logWarning(`Read submitted files of invite ${tokenHint(invite.token)}: ${reason}`, error instanceof UnreadableArchiveError ? null : error);
    return { kind: "unreadable", reason };
  };
  let tarball: Buffer | null;
  try {
    tarball = await deps.artifacts.get(key);
  } catch (error: unknown) {
    return unreadable(ARCHIVE_TEXT.damaged(errorMessage(error)), error);
  }
  if (tarball === null) return unreadable(ARCHIVE_TEXT.missing, null);
  try {
    return { kind: "files", files: submittedFiles(tarball) };
  } catch (error: unknown) {
    return unreadable(reasonOf(error), error);
  }
}

/** The files alone, for the walkthrough's record page: null when there are none to show; the walkthrough still runs. */
export async function loadSubmittedFiles(deps: Pick<Deps, "artifacts">, invite: InviteIn<"submitted">): Promise<readonly SubmittedFile[] | null> {
  const repo = await loadSubmittedRepo(deps, invite);
  return repo.kind === "files" ? repo.files : null;
}
