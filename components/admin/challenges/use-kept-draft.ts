"use client";

import { useEffect, useRef } from "react";
import type { Draft } from "./configuration-draft.ts";

/** Session storage key of an assessment's unsaved Setup. */
const keyOf = (challengeId: string) => `assessment-config-draft:${challengeId}`;

interface KeptDraft {
  readonly version: number;
  readonly draft: Draft;
}

function read(challengeId: string): KeptDraft | null {
  try {
    const raw = window.sessionStorage.getItem(keyOf(challengeId));
    return raw === null ? null : (JSON.parse(raw) as KeptDraft);
  } catch {
    return null;
  }
}

function write(challengeId: string, kept: KeptDraft | null): void {
  try {
    if (kept === null) window.sessionStorage.removeItem(keyOf(challengeId));
    else window.sessionStorage.setItem(keyOf(challengeId), JSON.stringify(kept));
  } catch {
    // A browser that refuses storage just loses the unsaved change, as before.
  }
}

export function useKeptDraft(challengeId: string, version: number, draft: Draft, isDirty: boolean, restore: (draft: Draft) => void): void {
  const isRestored = useRef(false);
  useEffect(() => {
    if (isRestored.current) return;
    isRestored.current = true;
    const kept = read(challengeId);
    if (kept !== null && kept.version === version) restore(kept.draft);
    else write(challengeId, null);
  }, [challengeId, version, restore]);
  useEffect(() => {
    if (!isRestored.current) return;
    write(challengeId, isDirty ? { version, draft } : null);
  }, [challengeId, version, draft, isDirty]);
}
