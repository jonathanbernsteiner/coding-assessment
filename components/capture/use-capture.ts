"use client";

import { useEffect, useState } from "react";
import type { CaptureAnswer } from "../../lib/capture/schema.ts";

/** How often a live view asks again (the server keeps one read per candidate for a few seconds). */
export const CAPTURE_REFRESH_MS = 15_000;

/** loading: no answer yet. hidden: no reviewer login in this browser (the panel is the team's only). */
export type CaptureState = { readonly kind: "loading" } | { readonly kind: "hidden" } | { readonly kind: "failed" } | { readonly kind: "answer"; readonly answer: CaptureAnswer };

const HTTP_UNAUTHORIZED = 401;

async function fetchCapture(url: string, signal: AbortSignal): Promise<CaptureState> {
  try {
    // "manual": without a login the /r gate answers with a redirect to the login page, not with JSON.
    const response = await fetch(url, { cache: "no-store", redirect: "manual", headers: { accept: "application/json" }, signal });
    if (response.type === "opaqueredirect" || response.status === HTTP_UNAUTHORIZED) return { kind: "hidden" };
    if (!response.ok) return { kind: "failed" };
    return { kind: "answer", answer: (await response.json()) as CaptureAnswer };
  } catch {
    return { kind: "failed" };
  }
}

const isFinal = (state: CaptureState) =>
  state.kind === "hidden" || (state.kind === "answer" && (state.answer.status === "ok" ? state.answer.view.source === "stored" : state.answer.isFinal === true));

/** What the asking needs from the browser: the ask itself, where answers go, and the page's visibility. */
export interface CapturePollDeps {
  readonly ask: (signal: AbortSignal) => Promise<CaptureState>;
  readonly onState: (next: CaptureState) => void;
  readonly isVisible: () => boolean;
  /** Calls `listener` whenever the page is shown or hidden; answers how to stop. */
  readonly watchVisibility: (listener: () => void) => () => void;
}

/**
 * Asks now and again every CAPTURE_REFRESH_MS while the page is visible, until an answer is final. One
 * ask at a time: coming back to the tab asks at once unless an ask is still on its way (no second loop).
 * Answers the stop, which also cancels the ask in flight.
 */
export function startCapturePolling({ ask, onState, isVisible, watchVisibility }: CapturePollDeps): () => void {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isAsking = false;
  let isDone = false;
  const tick = async () => {
    timer = undefined;
    if (isVisible()) {
      isAsking = true;
      const next = await ask(controller.signal);
      isAsking = false;
      if (controller.signal.aborted) return;
      onState(next);
      if (isFinal(next)) {
        isDone = true;
        return;
      }
    }
    timer = setTimeout(tick, CAPTURE_REFRESH_MS);
  };
  const stopWatching = watchVisibility(() => {
    if (!isVisible() || isAsking || isDone) return;
    clearTimeout(timer);
    void tick();
  });
  void tick();
  return () => {
    controller.abort();
    clearTimeout(timer);
    stopWatching();
  };
}

const browserVisibility = {
  isVisible: () => document.visibilityState === "visible",
  watchVisibility: (listener: () => void) => {
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  },
};

/**
 * The candidate's Live activity from the route, asked again every CAPTURE_REFRESH_MS while the page is
 * visible and the view is live; a stored view or a missing login ends the asking. A failed ask keeps
 * the last answer on screen.
 */
export function useCapture(url: string | null): CaptureState {
  const [state, setState] = useState<CaptureState>({ kind: "loading" });
  useEffect(() => {
    // Nothing to ask (the caller already knows the answer).
    if (url === null) return;
    return startCapturePolling({
      ...browserVisibility,
      ask: (signal) => fetchCapture(url, signal),
      onState: (next) => setState((previous) => (next.kind === "failed" && previous.kind === "answer" ? previous : next)),
    });
  }, [url]);
  return state;
}
