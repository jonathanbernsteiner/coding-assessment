import { z } from "zod";
import { ROLES } from "../challenges/roles.ts";
import { type Challenge, challengeSchema, DEFAULT_DEADLINE_DAYS, DEFAULT_READ_SECONDS, DEFAULT_TIME_LIMIT_MINUTES } from "../challenges/schema.ts";
import { checkStarterZip, freeIdFor, README_NAME, slugOf } from "../challenges/starter-zip.ts";
import type { ChallengeCatalog } from "../challenges/store.ts";
import type { ArtifactStore } from "../storage/artifact-store.ts";

export class UploadError extends Error {
  name = "UploadError";
}

export const UPLOAD_MESSAGES = {
  role: "Attach a role from the list.",
  fileName: "Upload a .zip file.",
  taken: "A challenge with this name was just created. Upload again.",
} as const;

const FIRST_VERSION = 1;
const MAX_FILE_NAME_LENGTH = 255;

/** What the upload form sends, checked at the boundary. */
export const uploadFieldsSchema = z.object({
  fileName: z.string(UPLOAD_MESSAGES.fileName).trim().min(1, UPLOAD_MESSAGES.fileName).max(MAX_FILE_NAME_LENGTH, UPLOAD_MESSAGES.fileName).regex(/\.zip$/i, UPLOAD_MESSAGES.fileName),
  roleTitle: z.string(UPLOAD_MESSAGES.role).refine((title) => ROLES.some((role) => role.title === title), UPLOAD_MESSAGES.role),
});
export type UploadFields = z.infer<typeof uploadFieldsSchema>;

export interface UploadDeps {
  readonly challenges: Pick<ChallengeCatalog, "list" | "create">;
  readonly artifacts: Pick<ArtifactStore, "putStarter" | "deleteStarter">;
  readonly now: () => Date;
}

export interface UploadInput extends UploadFields {
  readonly zip: Buffer;
}

/** "Library Loans v2" from "library-loans-v2" or "Library Loans v2.zip": the folder name, spaces for dashes and underscores. */
export function titleOf(folderName: string | null, fileName: string): string {
  const raw = folderName ?? fileName.replace(/\.zip$/i, "");
  const words = raw.replace(/[-_]+/g, " ").trim();
  return words === "" ? "Challenge" : words.charAt(0).toUpperCase() + words.slice(1);
}

const dateOf = (now: Date) => now.toISOString().slice(0, 10);

/** The record a fresh upload starts with: 30 min, 7 days, 20 s, no questions yet, the image pending. */
export function newChallengeRecord(id: string, title: string, roleTitle: string, archive: Challenge["starterArchive"], now: Date): Challenge {
  return challengeSchema.parse({
    id,
    title,
    role: roleTitle,
    createdOn: dateOf(now),
    timeLimitMinutes: DEFAULT_TIME_LIMIT_MINUTES,
    deadlineDays: DEFAULT_DEADLINE_DAYS,
    readSeconds: DEFAULT_READ_SECONDS,
    readme: README_NAME,
    transcriptionHint: `A software engineer explains their notes on the ${title} challenge.`,
    questions: [],
    version: FIRST_VERSION,
    updatedAt: now.toISOString(),
    snapshotState: "pending",
    snapshotAt: now.toISOString(),
    starterArchive: archive,
  });
}

/** Checks the zip, stores it, creates the record. The archive is removed again when the record cannot be created. */
export async function createChallengeFromUpload(deps: UploadDeps, input: UploadInput): Promise<Challenge> {
  const fields = uploadFieldsSchema.parse({ fileName: input.fileName, roleTitle: input.roleTitle });
  const checked = checkStarterZip(input.zip);
  const taken = new Set((await deps.challenges.list()).map((challenge) => challenge.id));
  const title = titleOf(checked.folderName, fields.fileName);
  const id = freeIdFor(slugOf(checked.folderName ?? fields.fileName), (candidate) => taken.has(candidate));
  const stored = await deps.artifacts.putStarter(id, input.zip);
  const record = newChallengeRecord(id, title, fields.roleTitle, { key: stored.key, bytes: stored.bytes, root: checked.root }, deps.now());
  if (await deps.challenges.create(record)) return record;
  await deps.artifacts.deleteStarter(id);
  throw new UploadError(UPLOAD_MESSAGES.taken);
}
