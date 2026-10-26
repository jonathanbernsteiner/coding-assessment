"use client";

import { useEffect } from "react";
import { REVIEW_TEXT } from "./texts.ts";

/** On a phone the tab row scrolls sideways: bring the open tab (Feedback, the last) into view, without moving the page. */
export function ActiveTabIntoView({ active }: { readonly active: string }) {
  useEffect(() => {
    const row = document.querySelector<HTMLElement>(`nav[aria-label="${REVIEW_TEXT.tabsLabel}"]`);
    const tab = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row === null || row === undefined || tab === null || tab === undefined || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = Math.max(0, tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2);
  }, [active]);
  return null;
}
