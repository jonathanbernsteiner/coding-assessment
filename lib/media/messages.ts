/** What candidates read when the camera, microphone, screen or upload gets in the way. */
export const MEDIA_MESSAGES = {
  cameraDenied:
    "Camera and microphone access is blocked. Allow both for this site in your browser settings (the icon next to the address bar), then try again.",
  cameraMissing: "We couldn't find a camera and a microphone. Connect them and try again.",
  cameraBusy: "Your camera or microphone is in use by another app. Close that app and try again.",
  cameraFailed: "We couldn't start your camera and microphone. Please try again.",
  micSwitchFailed: "We couldn't switch to that microphone, so the current one stays on.",
  /** The record page's microphone check (mic-health.ts): before a take starts, and the moment the microphone stops while recording. */
  micNotHeard: "We can't hear your microphone. Pick another one or check it isn't muted.",
  micBlocked:
    "Microphone access is blocked. Allow it for this site in your browser settings (the icon next to the address bar), then try again.",
  /** The take found no live microphone as it started (the check above was passed a moment before). */
  micLostAtStart: "Your microphone stopped as the recording began, so it did not start. Reload the page and check your microphone.",
  screenCancelled: "Screen sharing was cancelled. Click the button again and choose your entire screen.",
  screenFailed: "We couldn't start screen sharing. Please try again.",
  unsupported: "Your browser can't record this walkthrough. Please use a current Chrome, Edge or Firefox on a computer.",
  recorderFailed: "The recording stopped unexpectedly. Reload the page to continue where you left off.",
  uploadRetrying: "We couldn't upload part of your recording. We keep retrying; please check your internet connection.",
  sendRetrying: "We couldn't reach our server. We keep retrying; please check your internet connection.",
} as const;

/** The buttons beside MEDIA_MESSAGES.micNotHeard at the record page's microphone control. */
export const MIC_CHECK_TEXT = {
  retry: "Try again",
  confirm: "My microphone works",
} as const;

/** The microphone's own message for a failed open: blocked in the browser, or anything else. */
export function micErrorMessage(error: unknown): string {
  const name = errorName(error);
  return name === "NotAllowedError" || name === "SecurityError" ? MEDIA_MESSAGES.micBlocked : MEDIA_MESSAGES.micNotHeard;
}

/** A take was about to record without a live microphone: refused, never recorded without sound. */
export class NoMicrophoneError extends Error {
  name = "NoMicrophoneError";
}

/** The browser could not give us a stream for a reason we can name. */
export class MediaUnsupportedError extends Error {
  name = "MediaUnsupportedError";
}

/** The candidate shared a window or a tab instead of the entire screen. */
export class NotEntireScreenError extends Error {
  name = "NotEntireScreenError";
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "";
}

export function cameraErrorMessage(error: unknown): string {
  switch (errorName(error)) {
    case "NotAllowedError":
    case "SecurityError":
      return MEDIA_MESSAGES.cameraDenied;
    case "NotFoundError":
    case "OverconstrainedError":
      return MEDIA_MESSAGES.cameraMissing;
    case "NotReadableError":
    case "AbortError":
      return MEDIA_MESSAGES.cameraBusy;
    case "MediaUnsupportedError":
      return MEDIA_MESSAGES.unsupported;
    default:
      return MEDIA_MESSAGES.cameraFailed;
  }
}

/** Chrome reports a closed or cancelled screen picker as NotAllowedError. */
export function screenErrorMessage(error: unknown): string {
  switch (errorName(error)) {
    case "NotAllowedError":
      return MEDIA_MESSAGES.screenCancelled;
    case "MediaUnsupportedError":
    case "NotSupportedError":
      return MEDIA_MESSAGES.unsupported;
    default:
      return MEDIA_MESSAGES.screenFailed;
  }
}
