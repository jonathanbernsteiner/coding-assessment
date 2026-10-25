/**
 * Copy to role: an assessment for another role without
 * uploading the zip again. An invite names its assessment and an assessment its role, so a second
 * role gets its own copy: the same starter (stored again under the copy's id), clocks and questions,
 * a fresh workspace image, no candidates. The original and its candidates stay as they are.
 */
import { z } from "zod";
import { findRoleByTitle } from "../challenges/roles.ts";
import { type Challenge, challengeSchema, challengeTitleSchema } from "../challenges/schema.ts";
import { starterZipOf } from "../challenges/starter-download.ts";
import { checkStarterZip, freeIdFor, slugOf } from "../challenges/starter-zip.ts";
import type { ChallengeCatalog } from "../challenges/store.ts";
import type { RoleCatalog } from "../roles/store.ts";
import type { ArtifactStore } from "../storage/artifact-store.ts";
import { isTitleTaken, UPLOAD_MESSAGES, UploadError } from "./challenge-upload.ts";

export const COPY_MESSAGES = {
  role: "Pick a role from the list.",
  sameRole: "It already belongs to this role. Pick another one.",
  taken: "An assessment with this name was just created. Copy again.",
} as const;

const FIRST_VERSION = 1;

export const copyFormSchema = z.object({
  roleTitle: z.string(COPY_MESSAGES.role).trim().min(1, COPY_MESSAGES.role),
  title: challengeTitleSchema,
});
export type CopyForm = z.infer<typeof copyFormSchema>;

export interface CopyDeps {
  readonly challenges: Pick<ChallengeCatalog, "get" | "list" | "create">;
  readonly roles: Pick<RoleCatalog, "list">;
  readonly artifacts: Pick<ArtifactStore, "getStarter" | "putStarter" | "deleteStarter">;
  readonly now: () => Date;
}

/** The copy's record: the source's settings under a new id, title and role, created today, its image pending. */
function copyRecord(source: Challenge, id: string, form: CopyForm, archive: Challenge["starterArchive"], now: Date): Challenge {
  return challengeSchema.parse({
    ...source,
    id,
    title: form.title,
    role: form.roleTitle,
    createdOn: now.toISOString().slice(0, 10),
    version: FIRST_VERSION,
    updatedAt: now.toISOString(),
    snapshotId: null,
    snapshotState: "pending",
    snapshotAt: now.toISOString(),
    snapshotError: null,
    starterArchive: archive,
    archivedAt: null,
  });
}

/** Copies `sourceId` to the role `form.roleTitle` as `form.title`. Throws UploadError with the sentence the dialog shows. */
export async function copyChallengeToRole(deps: CopyDeps, sourceId: string, raw: unknown): Promise<Challenge> {
  const form = copyFormSchema.parse(raw);
  const source = await deps.challenges.get(sourceId);
  if (findRoleByTitle(await deps.roles.list(), form.roleTitle) === null) throw new UploadError(COPY_MESSAGES.role);
  if (source.role === form.roleTitle) throw new UploadError(COPY_MESSAGES.sameRole);
  const existing = await deps.challenges.list();
  if (isTitleTaken(form.title, existing)) throw new UploadError(UPLOAD_MESSAGES.titleTaken(form.title));
  const taken = new Set(existing.map((challenge) => challenge.id));
  const id = freeIdFor(slugOf(form.title), (candidate) => taken.has(candidate));
  const zip = await starterZipOf(source, deps.artifacts);
  const stored = await deps.artifacts.putStarter(id, zip);
  const record = copyRecord(source, id, form, { key: stored.key, bytes: stored.bytes, root: checkStarterZip(zip).root }, deps.now());
  if (await deps.challenges.create(record)) return record;
  await deps.artifacts.deleteStarter(id);
  throw new UploadError(COPY_MESSAGES.taken);
}
