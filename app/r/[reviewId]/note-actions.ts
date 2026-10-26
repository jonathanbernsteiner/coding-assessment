"use server";

import { firstIssue } from "../../../lib/admin/forms.ts";
import { loadConfig } from "../../../lib/config.ts";
import { logError } from "../../../lib/log.ts";
import { reviewIdSchema } from "../../../lib/review/identity.ts";
import { currentReviewer } from "../../../lib/server/current-reviewer.ts";
import { findInviteByReviewId } from "../../../lib/server/review-page.ts";
import { createStores } from "../../../lib/storage/stores.ts";
import { NoteError } from "../../../lib/verdicts/rules.ts";
import { NOTE_MESSAGES } from "../../../lib/verdicts/texts.ts";
import { noteFormSchema } from "../../../lib/verdicts/schema.ts";
import { saveNote } from "../../../lib/verdicts/service.ts";

export type NoteResult = { readonly ok: true; readonly message: string } | { readonly ok: false; readonly message: string };

const NOTE_SAVED = "Note saved.";
const NOTE_DELETED = "Note deleted.";
const failure = (message: string) => ({ ok: false, message }) as const;

/** The Feedback panel's note box: the logged in reviewer's own note on this submission. */
export async function saveNoteAction(rawReviewId: unknown, input: unknown): Promise<NoteResult> {
  const reviewer = await currentReviewer();
  if (reviewer === null) return failure(NOTE_MESSAGES.loggedOut);
  const id = reviewIdSchema.safeParse(rawReviewId);
  if (!id.success) return failure(NOTE_MESSAGES.notFound);
  const form = noteFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  try {
    const stores = createStores(loadConfig().storage, reviewer);
    const invite = await findInviteByReviewId(stores, id.data);
    if (invite === null) return failure(NOTE_MESSAGES.notFound);
    // No refresh() here: the box shows the result at once and refreshes the page in the background.
    await saveNote({ ...stores, now: () => new Date() }, invite.token, reviewer, form.data);
    return { ok: true, message: form.data.note === "" ? NOTE_DELETED : NOTE_SAVED };
  } catch (error: unknown) {
    if (error instanceof NoteError) return failure(error.message);
    logError("Save note action", error);
    return failure(NOTE_MESSAGES.unexpected);
  }
}
