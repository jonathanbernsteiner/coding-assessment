"use client";

import { useEffect, useState } from "react";
import type { CaptureAnswer } from "../../lib/capture/schema.ts";

/** How often a live view asks again (the server keeps one read per candidate for a few seconds). */
export const CAPTURE_REFRESH_MS = 15_000;

/** loading: no answer yet. hidden: no reviewer login in this browser (the panel is the team's only). */
export type CaptureState = { readonly kind: "loading" } | { readonly kind: "hidden" } | { readonly kind: "failed" } | { readonly kind: "answer"; readonly answer: CaptureAnswer };

const HTTP_UNAUTHORIZED = 401;

async function fetchCapture(url: string): Promise<CaptureState> {
  try {
    // "manual": without a login the /r gate answers with a redirect to the login page, not with JSON.
    const response = await fetch(url, { cache: "no-store", redirect: "manual", headers: { accept: "application/json" } });
    if (response.type === "opaqueredirect" || response.status === HTTP_UNAUTHORIZED) return { kind: "hidden" };
    if (!response.ok) return { kind: "failed" };
    return { kind: "answer", answer: (await response.json()) as CaptureAnswer };
  } catch {
    return { kind: "failed" };
  }
}

const isFinal = (state: CaptureState) =>
  state.kind === "hidden" || (state.kind === "answer" && (state.answer.status === "ok" ? state.answer.view.source === "stored" : state.answer.isFinal === true));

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
    let isCancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      if (document.visibilityState === "visible") {
        const next = await fetchCapture(url);
        if (isCancelled) return;
        setState((previous) => (next.kind === "failed" && previous.kind === "answer" ? previous : next));
        if (isFinal(next)) return;
      }
      timer = setTimeout(ask, CAPTURE_REFRESH_MS);
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible" || timer === undefined) return;
      clearTimeout(timer);
      void ask();
    };
    void ask();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      isCancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [url]);
  return state;
}
