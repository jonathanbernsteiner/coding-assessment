"use client";

import { useEffect, useRef, useState } from "react";

const COPIED_RESET_MS = 1_500;

export type CopyState = "idle" | "copied" | "failed";

/** Copies a text to the clipboard and says how it went for a moment; a blocked clipboard shows as failed. */
export function useCopy(text: string): { readonly state: CopyState; readonly copy: () => Promise<void> } {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), COPIED_RESET_MS);
  };

  return { state, copy };
}
