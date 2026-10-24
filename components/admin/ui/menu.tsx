"use client";

import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { classNames } from "./class-names.ts";
import { MoreIcon } from "./icons.tsx";
import { nextFocusIndex } from "./menu-focus.ts";
import { useDismiss } from "./use-dismiss.ts";

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly tone?: "danger";
  /** Greyed out, with `hint` saying when it becomes available. */
  readonly isDisabled?: boolean;
  readonly hint?: string;
}

interface MenuProps {
  /** The trigger's accessible name, e.g. "Actions for Ada Lovelace". */
  readonly label: string;
  readonly items: readonly MenuItem[];
  readonly onSelect: (id: string) => void;
}

function enabledItems(list: HTMLElement | null): readonly HTMLButtonElement[] {
  return list === null ? [] : [...list.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')];
}

/** Arrow keys, Home and End move the focus between the enabled items. */
function moveFocus(event: KeyboardEvent<HTMLDivElement>): void {
  const items = enabledItems(event.currentTarget);
  const next = nextFocusIndex(items.indexOf(document.activeElement as HTMLButtonElement), items.length, event.key);
  if (next === null) return;
  event.preventDefault();
  items[next]?.focus();
}

/** The "…" menu on a card or row. Opens on click, focuses its first item, closes on a choice, a click elsewhere or Escape. */
export function Menu({ label, items, onSelect }: MenuProps) {
  const [isOpen, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, isOpen, close);
  useEffect(() => {
    if (isOpen) enabledItems(list.current)[0]?.focus();
  }, [isOpen]);

  // Escape hands the focus back to the … button, so the keyboard user stays on the card.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") trigger.current?.focus();
    else moveFocus(event);
  };

  const pick = (id: string) => {
    setOpen(false);
    onSelect(id);
  };

  return (
    <div className="ui-menu" ref={root}>
      <button ref={trigger} type="button" className="ui-menu-trigger" aria-haspopup="menu" aria-expanded={isOpen} aria-label={label} onClick={() => setOpen(!isOpen)}>
        <MoreIcon />
      </button>
      {isOpen ? (
        <div className="ui-menu-list" role="menu" aria-label={label} ref={list} onKeyDown={onKeyDown}>
          {items.map((item) => (
            <button key={item.id} type="button" role="menuitem" disabled={item.isDisabled} title={item.hint} className={classNames("ui-menu-item", item.tone === "danger" && "ui-menu-item--danger")} onClick={() => pick(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
