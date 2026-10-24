import { type ArtifactRef, inviteTokenSchema } from "../invite/schema.ts";

/** The files a submission stores, by their stored name. */
export const ARTIFACT_NAMES = {
  notes: "NOTES.md",
  gitLog: "git-log.txt",
  tarball: "repo.tar.gz",
} as const;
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
}
