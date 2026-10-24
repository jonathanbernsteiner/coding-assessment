"use client";

import { useEffect, useRef, useState } from "react";

const SEARCH_DELAY_MS = 300;

/**
 * A search box that applies itself a moment after typing stops. It follows the URL when the URL
 * changes from elsewhere (Clear filters, Back), but never overwrites what is still being typed.
 */
export function useLiveSearch(current: string, apply: (q: string) => void) {
  const [text, setText] = useState(current);
  const requested = useRef(current);
  const applyRef = useRef(apply);

  useEffect(() => {
    applyRef.current = apply;
  }, [apply]);

  useEffect(() => {
    if (current === requested.current) return;
    requested.current = current;
    setText(current);
  }, [current]);

  useEffect(() => {
    const q = text.trim();
    if (q === requested.current) return undefined;
    const timer = setTimeout(() => {
      requested.current = q;
      applyRef.current(q);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return { text, setText };
}
