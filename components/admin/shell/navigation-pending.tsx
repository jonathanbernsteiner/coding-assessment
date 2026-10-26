"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** The pending UI after 1 s, then for at least 300 ms. */
const PENDING_MS = 1_000;
const PENDING_MIN_MS = 300;
/** A click whose page never arrives (a link the page itself handled) stops counting after this. */
const GIVE_UP_MS = 15_000;
/** Set on the clicked link while its page loads; styled in shell.css. */
const PENDING_ATTR = "data-nav-pending";
const LOADING_LABEL = "Loading the page";

/** The link a click follows inside this app, or null for a new tab, a download, another site or the page already open. */
function navigatingLink(event: MouseEvent, here: string): HTMLAnchorElement | null {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = (event.target as Element | null)?.closest?.("a[href]");
  if (!(link instanceof HTMLAnchorElement)) return null;
  if ((link.target !== "" && link.target !== "_self") || link.hasAttribute("download")) return null;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  return `${url.pathname}${url.search}` === here ? null : link;
}

/** Feedback while the next page loads: The page arriving (a new path or query) ends both. */
export function NavigationPending() {
  const pathname = usePathname() ?? "";
  const search = useSearchParams()?.toString() ?? "";
  const here = search === "" ? pathname : `${pathname}?${search}`;
  const [isBarShown, setBarShown] = useState(false);
  const pending = useRef<{ link: HTMLAnchorElement; timers: number[]; shownAt: number | null } | null>(null);

  useEffect(() => {
    const end = () => {
      const current = pending.current;
      if (current === null) return;
      current.timers.forEach((timer) => window.clearTimeout(timer));
      current.link.removeAttribute(PENDING_ATTR);
      pending.current = null;
      const shownFor = current.shownAt === null ? null : Date.now() - current.shownAt;
      if (shownFor === null) return setBarShown(false);
      window.setTimeout(() => setBarShown(false), Math.max(0, PENDING_MIN_MS - shownFor));
    };
    const start = (event: MouseEvent) => {
      const link = navigatingLink(event, here);
      if (link === null) return;
      end();
      link.setAttribute(PENDING_ATTR, "true");
      const entry = { link, timers: [] as number[], shownAt: null as number | null };
      entry.timers.push(
        window.setTimeout(() => {
          entry.shownAt = Date.now();
          setBarShown(true);
        }, PENDING_MS),
        window.setTimeout(end, GIVE_UP_MS),
      );
      pending.current = entry;
    };
    document.addEventListener("click", start, { capture: true });
    return () => {
      document.removeEventListener("click", start, { capture: true });
      end();
    };
  }, [here]);

  return isBarShown ? <div className="admin-nav-progress" role="progressbar" aria-label={LOADING_LABEL} /> : null;
}
