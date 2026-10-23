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

/**
 * Where the answer clips live. Local folder for dev (local-media-store.ts). Seam for Vercel Blob:
 * put() each file under `media/<token>/<name>` (private), answer size() from head(), and serve
 * ranges by redirecting the player to a short-lived signed URL.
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
}
