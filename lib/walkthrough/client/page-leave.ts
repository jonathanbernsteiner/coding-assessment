/**
 * Calls `flush` whenever the page may go away: hidden (another tab, minimised), about to unload
 * (reload, navigation; the old page still runs until the new one arrives, so the chunk can go up)
 * and hidden for good (pagehide). Returns the function that stops watching. Browser only.
 */
type Listening = Pick<EventTarget, "addEventListener" | "removeEventListener">;

export interface PageLeaveTargets {
  readonly window: Listening;
  readonly document: Listening & { readonly visibilityState: DocumentVisibilityState };
}

const WINDOW_EVENTS = ["beforeunload", "pagehide"] as const;

export function watchPageLeave(targets: PageLeaveTargets, flush: () => void): () => void {
  const onVisibility = () => {
    if (targets.document.visibilityState === "hidden") flush();
  };
  WINDOW_EVENTS.forEach((name) => targets.window.addEventListener(name, flush));
  targets.document.addEventListener("visibilitychange", onVisibility);
  return () => {
    WINDOW_EVENTS.forEach((name) => targets.window.removeEventListener(name, flush));
    targets.document.removeEventListener("visibilitychange", onVisibility);
  };
}
