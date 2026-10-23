import { inviteTokenSchema } from "../invite/schema.ts";

/** A stored media file cut from a recording (one answer's screen, camera or audio). */
export interface MediaRef {
  readonly key: string;
  readonly bytes: number;
}

export interface ByteRange {
  /** First byte, inclusive. */
  readonly start: number;
  /** Last byte, inclusive. */
  readonly end: number;
}

export const CLIP_KINDS = ["screen", "camera", "audio"] as const;
export type ClipKind = (typeof CLIP_KINDS)[number];

/** q3-screen.mp4, q3-camera.mp4, q3-audio.mp3 */
export const MEDIA_NAME_PATTERN = /^q[1-9]\d?-(?:(?:screen|camera)\.mp4|audio\.mp3)$/;
/** The clips a reviewer's browser may fetch: video only, never the transcriber's audio. */
export const PLAYABLE_NAME_PATTERN = /^q[1-9]\d?-(?:screen|camera)\.mp4$/;

export function clipName(question: number, kind: ClipKind): string {
  return kind === "audio" ? `q${question}-audio.mp3` : `q${question}-${kind}.mp4`;
}

/** Keys are `<token>/<name>`; both parts are checked so a key can never leave its folder. */
export function parseMediaKey(key: string): { readonly token: string; readonly name: string } {
  const [token = "", name = "", ...rest] = key.split("/");
  if (rest.length > 0 || !inviteTokenSchema.safeParse(token).success || !MEDIA_NAME_PATTERN.test(name)) {
    throw new Error(`Not a media key: ${key}`);
  }
  return { token, name };
}

/**
 * Where the answer clips live: a local folder for dev (local-media-store.ts), the private
 * Supabase bucket when hosted (supabase/media-store.ts), which hands players signed URLs.
 */
export interface MediaStore {
  /** Copies a local file in under the invite; an existing file of that name is replaced. */
  putFile(token: string, name: string, sourcePath: string): Promise<MediaRef>;
  /** Size in bytes; null when nothing is stored under the key. */
  size(key: string): Promise<number | null>;
  /** The whole file; null when nothing is stored under the key. */
  read(key: string): Promise<Buffer | null>;
  /** The bytes of `range` as a stream; null when nothing is stored under the key. */
  stream(key: string, range: ByteRange): Promise<ReadableStream<Uint8Array> | null>;
  /** Removes every media file of an invite. Safe when there is none. */
  deleteAll(token: string): Promise<void>;
  /**
   * A short-lived URL a browser can play the file from directly. Null when this store has no
   * such URLs (the local folder): the caller streams the bytes itself.
   */
  playbackUrl(key: string, expiresInSeconds: number): Promise<string | null>;
}
