"use client";

import { useEffect, useState } from "react";

const STORAGE_PREFIX = "assess:";

function readStored<T extends string>(key: string, options: readonly T[]): T | null {
  try {
    const value = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return options.find((option) => option === value) ?? null;
  } catch {
    return null;
  }
}

/**
 * A picker choice that survives the page's refreshes and remounts (the panel remounts when the
 * clock starts). Per viewer convenience only: without storage it simply starts at the default.
 */
export function useStoredChoice<T extends string>(key: string, options: readonly T[], initial: () => T) {
  const [choice, setChoice] = useState<T>(options[0]);
  useEffect(() => setChoice(readStored(key, options) ?? initial()), [key, options, initial]);
  const choose = (next: T) => {
    setChoice(next);
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, next);
    } catch {
      // Storage blocked (private window): the choice still applies to this page.
    }
  };
  return [choice, choose] as const;
}
