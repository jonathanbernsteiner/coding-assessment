"use client";

import Link from "next/link";
import { type KeyboardEvent, type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { classNames } from "./class-names.ts";
import { MoreIcon } from "./icons.tsx";
import { nextFocusIndex } from "./menu-focus.ts";
import { type MenuPosition, placeMenu } from "./menu-placement.ts";
import { useDismiss } from "./use-dismiss.ts";

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  /** A 16 px icon before the label. */
  readonly icon?: ReactNode;
  /** Opens a page instead of calling `onSelect`: the item is a link. */
  readonly href?: string;
  /** Destructive: red, last, after a separator. */
  readonly tone?: "danger";
  /** Greyed out, with `hint` under the label saying when it becomes available. */
  readonly isDisabled?: boolean;
  readonly hint?: string;
}

/** Where the list opens: below the trigger at its right edge (cards, rows) or above it at the left (the sidebar's user row). */
export type MenuPlacement = "bottom-end" | "top-start";

interface MenuProps {
  /** The trigger's accessible name, e.g. "Actions for Ada Lovelace". */
  readonly label: string;
  readonly items: readonly MenuItem[];
  readonly onSelect: (id: string) => void;
  /** What the trigger shows; the "…" icon when left out. */
  readonly trigger?: ReactNode;
  /** The trigger's class when it is not the "…" button, e.g. the sidebar's user row. */
  readonly triggerClassName?: string;
  readonly placement?: MenuPlacement;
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

interface MenuEntryProps {
  readonly item: MenuItem;
  readonly hasSeparator: boolean;
  readonly onPick: (id: string) => void;
}

function MenuEntry({ item, hasSeparator, onPick }: MenuEntryProps) {
  const className = classNames("ui-menu-item", item.tone === "danger" && "ui-menu-item--danger");
  const content = (
    <>
      {item.icon}
      <span className="ui-menu-text">
        {item.label}
        {item.hint === undefined ? null : <span className="ui-menu-hint">{item.hint}</span>}
      </span>
    </>
  );
  return (
    <>
      {hasSeparator ? <div className="ui-menu-separator" role="separator" /> : null}
      {item.href !== undefined && item.isDisabled !== true ? (
        <Link role="menuitem" href={item.href} className={className} onClick={() => onPick(item.id)}>
          {content}
        </Link>
      ) : (
        <button type="button" role="menuitem" disabled={item.isDisabled} className={className} onClick={() => onPick(item.id)}>
          {content}
        </button>
      )}
    </>
  );
}

/**
 * Keeps an open list next to its trigger in a fixed layer: measured when it opens and again on any
 * scroll or resize, so no table's scroll box clips it and it never reaches past the screen's edge.
 * Null until measured (the list is rendered hidden for that one frame).
 */
function useMenuPosition(isOpen: boolean, placement: MenuPlacement, trigger: RefObject<HTMLButtonElement | null>, list: RefObject<HTMLDivElement | null>): MenuPosition | null {
  const [position, setPosition] = useState<MenuPosition | null>(null);
  useLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }
    const place = () => {
      if (trigger.current === null || list.current === null) return;
      setPosition(placeMenu(trigger.current.getBoundingClientRect(), list.current.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }, placement));
    };
    place();
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, { capture: true });
    };
  }, [isOpen, placement, trigger, list]);
  return position;
}

/** The "…" menu on a card or row, or any trigger's menu. Opens on click, focuses its first item, closes on a choice, a click elsewhere or Escape. */
export function Menu({ label, items, onSelect, trigger, triggerClassName, placement = "bottom-end" }: MenuProps) {
  const [isOpen, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, isOpen, close);
  const position = useMenuPosition(isOpen, placement, triggerRef, list);
  const isPlaced = position !== null;
  useEffect(() => {
    if (isPlaced) enabledItems(list.current)[0]?.focus();
  }, [isPlaced]);

  // Escape hands the focus back to the trigger, so the keyboard user stays where they were.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") triggerRef.current?.focus();
    else moveFocus(event);
  };

  const pick = (id: string) => {
    setOpen(false);
    onSelect(id);
  };

  const isDefaultTrigger = trigger === undefined;
  return (
    <div className={classNames("ui-menu", !isDefaultTrigger && "ui-menu--custom")} ref={root}>
      <button
        ref={triggerRef}
        type="button"
        className={isDefaultTrigger ? "ui-menu-trigger" : triggerClassName}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={isDefaultTrigger ? label : undefined}
        onClick={() => setOpen(!isOpen)}
      >
        {isDefaultTrigger ? <MoreIcon /> : trigger}
      </button>
      {isOpen ? (
        <div className="ui-menu-list ui-menu-list--fixed" role="menu" aria-label={label} ref={list} onKeyDown={onKeyDown} style={position ?? { visibility: "hidden" }}>
          {items.map((item, index) => (
            <MenuEntry key={item.id} item={item} hasSeparator={item.tone === "danger" && index > 0 && items[index - 1]?.tone !== "danger"} onPick={pick} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
