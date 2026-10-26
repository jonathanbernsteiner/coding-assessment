"use client";

import { useEffect, useRef } from "react";
import { type Draft, type KeptDraft, parseKeptDraft } from "./configuration-draft.ts";

/** Session storage key of an assessment's unsaved Setup. */
const keyOf = (challengeId: string) => `assessment-config-draft:${challengeId}`;

/** The kept draft, checked against the form's fields; one that does not fit (an older shape) is null and dropped. */
function read(challengeId: string): KeptDraft | null {
  try {
    const raw = window.sessionStorage.getItem(keyOf(challengeId));
    return raw === null ? null : parseKeptDraft(raw);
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

/**
 * Keeps the Setup tab's unsaved change while the reviewer looks at another tab: the draft lives in this tab's session storage for
 * the version it was made on, comes back when the tab opens again, and goes once it is saved or undone.
 * A save by someone else in between (another version) drops it, and so does a draft that does not fit the form.
 */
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
