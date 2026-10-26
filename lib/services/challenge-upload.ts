/**
 * New challenge from a zip: the zip is checked, stored as the challenge's
 * starter archive, and a record is created with the defaults; the snapshot job then builds its
 * workspace image. Two ways in: the local server takes the zip in a multipart request; hosted, the
 * browser PUTs it straight into storage under an upload id (a Vercel function takes 4.5 MB at most)
 * and the server reads it back from there. Throws a StarterZipError or an UploadError with the
 * message for the uploader.
 */
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { findRoleByTitle } from "../challenges/roles.ts";
import { type Challenge, challengeSchema, DEFAULT_DEADLINE_DAYS, DEFAULT_READ_SECONDS, DEFAULT_TIME_LIMIT_MINUTES } from "../challenges/schema.ts";
import { checkStarterZip, freeIdFor, MAX_STARTER_ZIP_BYTES, README_NAME, slugOf, STARTER_ZIP_MESSAGES } from "../challenges/starter-zip.ts";
import type { ChallengeCatalog } from "../challenges/store.ts";
import type { RoleCatalog } from "../roles/store.ts";
import { type ArtifactStore, type SignedUpload, uploadIdSchema } from "../storage/artifact-store.ts";

export class UploadError extends Error {
  name = "UploadError";
}

export const UPLOAD_MESSAGES = {
  role: "Attach a role from the list.",
  fileName: "Upload a .zip file.",
  titleTaken: (title: string) => `An assessment called "${title}" exists already. Enter another title.`,
  taken: "An assessment with this name was just created. Upload again.",
  missing: "The zip did not arrive in storage. Upload it again.",
  noDirect: "This server takes uploads through its own route, not straight into storage.",
} as const;

const FIRST_VERSION = 1;
const MAX_FILE_NAME_LENGTH = 255;
const MAX_TITLE_LENGTH = 80;
const UPLOAD_ID_BYTES = 16;

/** What the upload form sends, checked at the boundary. */
export const uploadFieldsSchema = z.object({
  fileName: z.string(UPLOAD_MESSAGES.fileName).trim().min(1, UPLOAD_MESSAGES.fileName).max(MAX_FILE_NAME_LENGTH, UPLOAD_MESSAGES.fileName).regex(/\.zip$/i, UPLOAD_MESSAGES.fileName),
  // Any stored role, the ones made after the seed included: createChallengeFromUpload checks it exists.
  roleTitle: z.string(UPLOAD_MESSAGES.role).trim().min(1, UPLOAD_MESSAGES.role).max(MAX_TITLE_LENGTH, UPLOAD_MESSAGES.role),
  /** The title the uploader typed; empty means the zip's folder name (the file name when the README is at the root). */
  title: z.preprocess((value) => (typeof value === "string" ? value.trim() : ""), z.string().max(MAX_TITLE_LENGTH, `Keep the title under ${MAX_TITLE_LENGTH} characters.`)),
});
export type UploadFields = z.infer<typeof uploadFieldsSchema>;

/** The fields plus the size the browser announced before the direct upload starts. */
const beginUploadSchema = uploadFieldsSchema.extend({
  bytes: z.number(STARTER_ZIP_MESSAGES.empty).int(STARTER_ZIP_MESSAGES.empty).positive(STARTER_ZIP_MESSAGES.empty).max(MAX_STARTER_ZIP_BYTES, STARTER_ZIP_MESSAGES.tooBig),
});

export interface UploadDeps {
  readonly challenges: Pick<ChallengeCatalog, "list" | "create">;
  /** The role the upload is attached to must be one of these. */
  readonly roles: Pick<RoleCatalog, "list">;
  readonly artifacts: Pick<ArtifactStore, "putStarter" | "deleteStarter" | "signUpload" | "getUpload" | "moveUploadToStarter" | "deleteUpload">;
  readonly now: () => Date;
}

export interface UploadInput extends Omit<UploadFields, "title"> {
  readonly title?: string;
  readonly zip: Buffer;
  /** Set when the zip already sits in storage under this upload id (direct upload): it is moved, not written again. */
  readonly uploadId?: string;
}

/** "Library Loans v2" from "library-loans-v2" or "Library Loans v2.zip": the folder name, spaces for dashes and underscores. */
export function titleOf(folderName: string | null, fileName: string): string {
  const raw = folderName ?? fileName.replace(/\.zip$/i, "");
  const words = raw.replace(/[-_]+/g, " ").trim();
  return words === "" ? "Assessment" : words.charAt(0).toUpperCase() + words.slice(1);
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

/** No two challenges share a title, in any letter case: the list and the invite dialogs would show twins. */
export function isTitleTaken(title: string, challenges: readonly Pick<Challenge, "title">[]): boolean {
  return challenges.some((challenge) => challenge.title.toLowerCase() === title.toLowerCase());
}

/** Checks the zip, stores it, creates the record. The archive is removed again when the record cannot be created. */
export async function createChallengeFromUpload(deps: UploadDeps, input: UploadInput): Promise<Challenge> {
  const fields = uploadFieldsSchema.parse({ fileName: input.fileName, roleTitle: input.roleTitle, title: input.title ?? "" });
  const checked = checkStarterZip(input.zip);
  if (findRoleByTitle(await deps.roles.list(), fields.roleTitle) === null) throw new UploadError(UPLOAD_MESSAGES.role);
  const existing = await deps.challenges.list();
  const taken = new Set(existing.map((challenge) => challenge.id));
  const title = fields.title === "" ? titleOf(checked.folderName, fields.fileName) : fields.title;
  if (isTitleTaken(title, existing)) throw new UploadError(UPLOAD_MESSAGES.titleTaken(title));
  const id = freeIdFor(slugOf(fields.title === "" ? (checked.folderName ?? fields.fileName) : title), (candidate) => taken.has(candidate));
  const stored = input.uploadId === undefined ? await deps.artifacts.putStarter(id, input.zip) : await deps.artifacts.moveUploadToStarter(input.uploadId, id);
  const record = newChallengeRecord(id, title, fields.roleTitle, { key: stored.key, bytes: stored.bytes, root: checked.root }, deps.now());
  if (await deps.challenges.create(record)) return record;
  await deps.artifacts.deleteStarter(id);
  throw new UploadError(UPLOAD_MESSAGES.taken);
}

export interface DirectUpload extends SignedUpload {
  readonly uploadId: string;
}

/**
 * Step one of a direct upload: the fields and the size are checked, an upload id is minted and the
 * PUT URL signed. Null when the store takes no direct uploads (local files: the multipart route then).
 */
export async function beginDirectUpload(artifacts: Pick<ArtifactStore, "signUpload">, raw: unknown): Promise<DirectUpload | null> {
  beginUploadSchema.parse(raw);
  const uploadId = randomBytes(UPLOAD_ID_BYTES).toString("hex");
  const signed = await artifacts.signUpload(uploadId);
  return signed === null ? null : { uploadId, ...signed };
}

/**
 * Step two: the zip the browser PUT is read back, checked and moved under the challenge's id. Whatever
 * goes wrong, the pending upload is removed, so a refused zip leaves nothing behind.
 */
export async function finishDirectUpload(deps: UploadDeps, rawUploadId: unknown, fields: UploadFields): Promise<Challenge> {
  const uploadId = uploadIdSchema.safeParse(rawUploadId);
  if (!uploadId.success) throw new UploadError(UPLOAD_MESSAGES.missing);
  try {
    const zip = await deps.artifacts.getUpload(uploadId.data);
    if (zip === null) throw new UploadError(UPLOAD_MESSAGES.missing);
    return await createChallengeFromUpload(deps, { ...fields, zip, uploadId: uploadId.data });
  } finally {
    await deps.artifacts.deleteUpload(uploadId.data);
  }
}
