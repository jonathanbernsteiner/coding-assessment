"use client";

import Link from "next/link";
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { WalkEntry } from "../../lib/review/list-context.ts";
import { ChevronDownIcon, SearchIcon } from "../admin/ui/icons.tsx";
import { nextFocusIndex } from "../admin/ui/menu-focus.ts";
import { StatusChipView } from "../admin/ui/status-chip.tsx";
import { useDismiss } from "../admin/ui/use-dismiss.ts";
import { REVIEW_TEXT } from "./texts.ts";

interface ReviewSwitcherProps {
  /** The candidate's name as the page's heading; the chevron sits right after it. */
  readonly children: ReactNode;
  /** The other candidates of the list the reviewer came from, in its order. */
  readonly others: readonly WalkEntry[];
}

const items = (list: HTMLElement | null): readonly HTMLElement[] => (list === null ? [] : [...list.querySelectorAll<HTMLElement>('[role="menuitem"]')]);
const matches = (entry: WalkEntry, search: string) => entry.name.toLowerCase().includes(search.trim().toLowerCase());

export function ReviewSwitcher({ children, others }: ReviewSwitcherProps) {
  const [isOpen, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const root = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    setSearch("");
  }, []);
  useDismiss(root, isOpen, close);
  useEffect(() => {
    if (isOpen) field.current?.focus();
  }, [isOpen]);
  const shown = others.filter((entry) => matches(entry, search));

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      close();
      trigger.current?.focus();
      return;
    }
    // Home and End move the caret in the search field, not the focus.
    if (event.target === field.current && (event.key === "Home" || event.key === "End")) return;
    const entries = items(list.current);
    const next = nextFocusIndex(entries.indexOf(document.activeElement as HTMLElement), entries.length, event.key);
    if (next === null) return;
    event.preventDefault();
    entries[next]?.focus();
  };

  return (
    <span className="review-switcher" ref={root}>
      {children}
      <button ref={trigger} type="button" className="review-switcher-trigger" aria-haspopup="menu" aria-expanded={isOpen} aria-label={REVIEW_TEXT.switcher} onClick={() => (isOpen ? close() : setOpen(true))}>
        <ChevronDownIcon />
      </button>
      {isOpen ? (
        <div className="ui-menu-list review-switcher-list" onKeyDown={onKeyDown}>
          <label className="review-switcher-search">
            <SearchIcon />
            <input ref={field} type="search" value={search} placeholder={REVIEW_TEXT.switcherSearch} aria-label={REVIEW_TEXT.switcherSearch} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <div role="menu" aria-label={REVIEW_TEXT.switcher} ref={list} className="review-switcher-items">
            {shown.length === 0 ? <p className="review-switcher-empty">{others.length === 0 ? REVIEW_TEXT.switcherEmpty : REVIEW_TEXT.switcherNoMatch}</p> : null}
            {shown.map((entry) => (
              <Link key={entry.reviewId} role="menuitem" href={entry.href} className="ui-menu-item review-switcher-item" onClick={close}>
                <span className="review-switcher-name">{entry.name}</span>
                <StatusChipView view={entry.status} />
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </span>
  );
}
