"use client";

import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** The element at the right end of the settings topbar that a page's primary button goes into. */
export const SETTINGS_TOPBAR_SLOT_ID = "settings-topbar-actions";

/**
 * A settings page's primary button (Invite teammate, a page's one Save) at the right end of the
 * topbar, where every admin page has its primary action. The topbar belongs to the
 * settings layout, so the page hands the button over; it shows once the page is interactive.
 */
export function TopbarActions({ children }: { readonly children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById(SETTINGS_TOPBAR_SLOT_ID)), []);
  return slot === null ? null : createPortal(children, slot);
}
