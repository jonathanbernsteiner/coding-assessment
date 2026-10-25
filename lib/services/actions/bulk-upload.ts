/**
 * "Add candidates from a file": the sheet's rows become invites with status
 * `uploaded`, listed under "Awaiting invite" on the board and emailed only by "Invite all" (or the
 * row's Invite), which makes them Invited with the deadline counted from that moment.
 */
import type { AdminDeps } from "../../admin/deps.ts";
import { ADMIN_MESSAGES, AdminError } from "../../admin/errors.ts";
import type { UploadForm } from "../../admin/forms.ts";
import { sendInvitation } from "../../admin/send.ts";
import { requireListedInvite, updateInvite } from "../../admin/update.ts";
import { inviteDeadline } from "../../invite/deadline.ts";
import { buildInvite, candidateLink } from "../../invite/new-invite.ts";
import { hasStatus, type Invite, newInviteInputSchema } from "../../invite/schema.ts";
import { refuseNotInvitable } from "../create-invite.ts";
import { parseCandidateSheet, type SheetRow } from "./candidate-sheet.ts";

export interface UploadOutcome {
  readonly added: readonly Invite[];
  /** Emails already on this challenge, left out. */
  readonly skipped: readonly string[];
  readonly problems: readonly string[];
}

type UploadDeps = Pick<AdminDeps, "invites" | "challenges" | "roles" | "now">;

/** Same email, same challenge, not removed: already there, whatever its state. */
async function isAlreadyInvited(deps: UploadDeps, row: SheetRow, challengeId: string): Promise<boolean> {
  const listed = await deps.invites.listByEmail(row.email);
  return listed.some((invite) => invite.removedAt === null && invite.challengeId === challengeId);
}

async function addRow(deps: UploadDeps, row: SheetRow, form: UploadForm, now: Date): Promise<Invite | null> {
  if (await isAlreadyInvited(deps, row, form.challengeId)) return null;
  const input = newInviteInputSchema.parse({ name: row.name, email: row.email, challengeId: form.challengeId });
  const challenge = await deps.challenges.get(form.challengeId);
  const invite: Invite = { ...buildInvite(input, challenge, now), state: { status: "uploaded" }, source: "upload", section: form.section === "" ? null : form.section };
  await deps.invites.create(invite);
  return invite;
}

/** Stores one uploaded invite per new row, in sheet order. Throws when the sheet holds no usable row. */
export async function bulkUpload(deps: UploadDeps, form: UploadForm): Promise<UploadOutcome> {
  const { rows, problems } = parseCandidateSheet(form.sheet);
  if (rows.length === 0) throw new AdminError(problems[0] ?? ADMIN_MESSAGES.nothingToUpload);
  await refuseNotInvitable(deps.roles, await deps.challenges.get(form.challengeId));
  const now = deps.now();
  const outcome = await rows.reduce<Promise<UploadOutcome>>(
    async (done, row) => {
      const current = await done;
      const added = await addRow(deps, row, form, now);
      return added === null ? { ...current, skipped: [...current.skipped, row.email] } : { ...current, added: [...current.added, added] };
    },
    Promise.resolve({ added: [], skipped: [], problems }),
  );
  return outcome;
}

export interface InviteAllOutcome {
  readonly invited: number;
  readonly emailed: number;
}

/** Uploaded becomes Invited now: the invite date and deadline count from today, and the invitation goes out when email is set up. */
async function inviteOne(deps: AdminDeps, token: string, origin: string): Promise<boolean> {
  const current = await requireListedInvite(deps, token);
  const challenge = await deps.challenges.get(current.challengeId);
  await refuseNotInvitable(deps.roles, challenge);
  const { after } = await updateInvite(deps, token, (invite) => {
    if (!hasStatus(invite, "uploaded")) throw new AdminError(ADMIN_MESSAGES.notUploaded);
    const now = deps.now();
    const deadline = inviteDeadline(now, challenge.deadlineDays).toISOString();
    return { ...invite, version: invite.version + 1, createdAt: now.toISOString(), deadline, desktopEditors: challenge.desktopEditors, state: { status: "invited", lastError: null } };
  });
  if (deps.mailer === null) return false;
  return (await sendInvitation({ ...deps, mailer: deps.mailer }, after, candidateLink(origin, token))).isEmailed;
}

/** "Invite all" (or one row's Invite): every token in turn; one failure does not stop the rest. */
export async function inviteUploaded(deps: AdminDeps, tokens: readonly string[], origin: string): Promise<InviteAllOutcome> {
  const results = await Promise.allSettled(tokens.map((token) => inviteOne(deps, token, origin)));
  const done = results.filter((result): result is PromiseFulfilledResult<boolean> => result.status === "fulfilled");
  return { invited: done.length, emailed: done.filter((result) => result.value).length };
}
