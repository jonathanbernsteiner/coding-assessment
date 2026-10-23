import type { ArtifactRef } from "../invite/schema.ts";

/** The files a submission stores, by their stored name. */
export const ARTIFACT_NAMES = {
  notes: "NOTES.md",
  gitLog: "git-log.txt",
  tarball: "repo.tar.gz",
} as const;
export type ArtifactName = (typeof ARTIFACT_NAMES)[keyof typeof ARTIFACT_NAMES];

/**
 * Where submitted files live. Local folder for dev; Vercel Blob or similar later,
 * behind the same two methods.
 */
export interface ArtifactStore {
  put(token: string, name: ArtifactName, content: Buffer): Promise<ArtifactRef>;
  /** Returns null when nothing is stored under the key. */
  get(key: string): Promise<Buffer | null>;
}
