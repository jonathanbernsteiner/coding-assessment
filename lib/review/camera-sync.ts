/**
 * The review player's camera picture follows the screen clip, which carries the controls and the
 * sound: it plays and pauses with it, takes its speed, and seeks only when the two drift apart.
 * Works on the few media members it needs, so tests can pass plain objects instead of <video>s.
 */

/** Further apart than this, the camera jumps to the screen's time; closer, it plays along untouched. */
export const MAX_DRIFT_SECONDS = 0.3;

export interface SyncedMedia {
  currentTime: number;
  playbackRate: number;
  readonly duration: number;
  readonly paused: boolean;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/**
 * Where the camera has to seek to stay with the screen, or null to leave it playing. A camera clip a
 * little shorter than its screen clip rests on its last frame instead of seeking on every time update;
 * a duration that is no finite number (a recorder's WebM before it is indexed) never holds a seek back.
 */
export function cameraSeekTarget(cameraSeconds: number, screenSeconds: number, cameraDuration: number): number | null {
  if (Math.abs(cameraSeconds - screenSeconds) <= MAX_DRIFT_SECONDS) return null;
  if (!Number.isFinite(cameraDuration) || screenSeconds < cameraDuration) return screenSeconds;
  return cameraSeconds >= cameraDuration - MAX_DRIFT_SECONDS ? null : cameraDuration;
}

function follow(camera: SyncedMedia, screen: SyncedMedia): void {
  const target = cameraSeekTarget(camera.currentTime, screen.currentTime, camera.duration);
  if (target !== null) camera.currentTime = target;
}

function playAlong(camera: SyncedMedia, screen: SyncedMedia): void {
  follow(camera, screen);
  // A camera that cannot play (still loading, autoplay rules) must never stop the screen.
  void camera.play().catch(() => undefined);
}

/**
 * Ties `camera` to `screen` and returns the undo. A screen already playing when they are tied
 * (the clip changed while playing) starts the camera at once.
 */
export function bindCamera(screen: SyncedMedia, camera: SyncedMedia): () => void {
  const handlers: readonly (readonly [string, () => void])[] = [
    ["playing", () => playAlong(camera, screen)],
    ["pause", () => camera.pause()],
    ["waiting", () => camera.pause()],
    ["ended", () => camera.pause()],
    ["seeked", () => follow(camera, screen)],
    ["timeupdate", () => follow(camera, screen)],
    ["ratechange", () => {
      camera.playbackRate = screen.playbackRate;
    }],
  ];
  handlers.forEach(([type, handler]) => screen.addEventListener(type, handler));
  camera.playbackRate = screen.playbackRate;
  if (!screen.paused) playAlong(camera, screen);
  return () => handlers.forEach(([type, handler]) => screen.removeEventListener(type, handler));
}
