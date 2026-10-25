import { z } from "zod";
import { challengeIdSchema } from "../challenges/schema.ts";
import { type ArtifactRef, inviteTokenSchema } from "../invite/schema.ts";

/** An uploaded challenge's zip is stored under its id: `starters/<id>/starter.zip` beside the submissions. */
export const STARTERS_FOLDER = "starters";
export const STARTER_ARCHIVE_NAME = "starter.zip";
/** A zip on its way in from the browser (direct upload) waits under `uploads/<upload id>/starter.zip` until the server checked it. */
export const UPLOADS_FOLDER = "uploads";
const UPLOAD_ID_HEX_LENGTH = 32;

/** The id of a pending direct upload: 16 random bytes as hex, minted by the server. */
export const uploadIdSchema = z.string().regex(new RegExp(`^[0-9a-f]{${UPLOAD_ID_HEX_LENGTH}}$`), "An upload id is 32 hex characters");

/** Where a pending upload sits; the id is checked so a key can never leave its folder. */
export function uploadKey(uploadId: string): string {
  const parsed = uploadIdSchema.safeParse(uploadId);
  if (!parsed.success) throw new Error("Refusing an upload id that is not 32 hex characters");
  return `${UPLOADS_FOLDER}/${parsed.data}/${STARTER_ARCHIVE_NAME}`;
}

/** What the browser needs to PUT a zip straight into storage: the URL carries its own token. */
export interface SignedUpload {
  readonly url: string;
  /** Headers the PUT must send. */
  readonly headers: Readonly<Record<string, string>>;
}

/** The key stored on the challenge record; the id is checked so a key can never leave its folder. */
export function starterArchiveKey(challengeId: string): string {
  const parsed = challengeIdSchema.safeParse(challengeId);
  if (!parsed.success) throw new Error("Refusing a challenge id that is not lower case letters, digits and dashes");
  return `${STARTERS_FOLDER}/${parsed.data}/${STARTER_ARCHIVE_NAME}`;
}

/** The files a submission stores, by their stored name. */
export const ARTIFACT_NAMES = {
  notes: "NOTES.md",
  gitLog: "git-log.txt",
  tarball: "repo.tar.gz",
  /** `git log --numstat` of the session (lib/review/commit-log.ts), stored since Oct 25; older submissions lack it. */
  commitLog: "commits.txt",
  /** The AI tools' session files (lib/ai-prompts), packed by workspace/ai-sessions.ts. */
  aiSessions: "ai-sessions.tar.gz",
  /** Live activity's text at the submit (lib/capture/script.ts, secrets masked): file edits and terminal commands. Stored since Oct 26; older submissions lack it. */
  activity: "activity.txt",
} as const;

/** Where a submission file sits: the key put() hands back for it. */
export const artifactKeyOf = (token: string, name: ArtifactName): string => `${token}/${name}`;
export type ArtifactName = (typeof ARTIFACT_NAMES)[keyof typeof ARTIFACT_NAMES];
const KNOWN_NAMES: ReadonlySet<string> = new Set(Object.values(ARTIFACT_NAMES));

/** Keys are `<token>/<name>`; both parts are checked so a key can never leave its folder. */
export function parseArtifactKey(key: string): { readonly token: string; readonly name: string } {
  const [token = "", name = "", ...rest] = key.split("/");
  if (rest.length > 0 || !inviteTokenSchema.safeParse(token).success || !KNOWN_NAMES.has(name)) {
    throw new Error(`Not a submission artifact key: ${key}`);
  }
  return { token, name };
}

/**
 * Where submitted files live: a local folder for dev, the private Supabase bucket when hosted.
 */
export interface ArtifactStore {
  put(token: string, name: ArtifactName, content: Buffer): Promise<ArtifactRef>;
  /** Returns null when nothing is stored under the key. */
  get(key: string): Promise<Buffer | null>;
  /** Removes every submitted file of an invite. Safe when there is none. */
  deleteAll(token: string): Promise<void>;
  /** Stores an uploaded challenge's zip, replacing what was there. */
  putStarter(challengeId: string, content: Buffer): Promise<ArtifactRef>;
  /** The stored zip; null when the challenge has none. */
  getStarter(challengeId: string): Promise<Buffer | null>;
  /** Removes the zip. Safe when there is none. */
  deleteStarter(challengeId: string): Promise<void>;
  /** A URL the browser PUTs a zip to, under the upload id; null when this store takes no direct uploads (local files). */
  signUpload(uploadId: string): Promise<SignedUpload | null>;
  /** The zip a direct upload left; null when nothing arrived. */
  getUpload(uploadId: string): Promise<Buffer | null>;
  /** Makes a checked upload the challenge's starter archive (the upload folder is emptied). Throws when nothing is there. */
  moveUploadToStarter(uploadId: string, challengeId: string): Promise<ArtifactRef>;
  /** Removes a pending upload. Safe when there is none. */
  deleteUpload(uploadId: string): Promise<void>;
}
