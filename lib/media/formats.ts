/** Recording formats and rates. Pure, so tests can pass their own support check. */

/** Each recorder hands over a chunk this often; a crash loses at most this much video. */
export const CHUNK_INTERVAL_MS = 2_000;
/** Code on a screen compresses well; this keeps a 25 minute take around 300 MB. */
export const SCREEN_VIDEO_BITS_PER_SECOND = 1_500_000;
export const CAMERA_VIDEO_BITS_PER_SECOND = 300_000;
export const AUDIO_BITS_PER_SECOND = 64_000;

/** Best first: VP9 WebM where available (Chrome, Edge, Firefox), MP4 for Safari. */
export const SCREEN_MIME_TYPES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"] as const;
export const CAMERA_MIME_TYPES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"] as const;

export function pickMimeType(candidates: readonly string[], isSupported: (mimeType: string) => boolean): string | null {
  return candidates.find((mimeType) => isSupported(mimeType)) ?? null;
}
