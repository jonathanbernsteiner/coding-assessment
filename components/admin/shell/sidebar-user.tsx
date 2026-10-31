"use client";

import Link from "next/link";
import { type CSSProperties, type KeyboardEvent, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ShellActor } from "../../../lib/admin/sidebar.ts";
import { displayNameOf } from "../../../lib/team/display-name.ts";
import { ChevronsUpDownIcon, LogOutIcon, SettingsIcon } from "../ui/icons.tsx";
import { nextFocusIndex } from "../ui/menu-focus.ts";
import { placeMenu } from "../ui/menu-placement.ts";
import { useDismiss } from "../ui/use-dismiss.ts";
import "../../team/user-menu.css";
import { Avatar } from "../ui/avatar.tsx";
import { SHELL_TEXT } from "../texts.ts";

interface SidebarUserProps {
  readonly actor: ShellActor;
  /** Where Settings goes. */
  readonly settingsHref: string;
  /** The server action that ends the login (app/r/login/actions.ts). */
  readonly onLogOut: () => Promise<void>;
}


const menuItems = (list: HTMLElement | null) => (list === null ? [] : [...list.querySelectorAll<HTMLElement>('[role="menuitem"]')]);

/** Hidden for the one frame it takes to measure the list, then at its spot. */
const MEASURING: CSSProperties = { visibility: "hidden", top: 0, left: 0 };

function useUserMenuStyle(isOpen: boolean, trigger: RefObject<HTMLButtonElement | null>, list: RefObject<HTMLDivElement | null>): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>(MEASURING);
  useLayoutEffect(() => {
    if (!isOpen) {
      setStyle(MEASURING);
      return;
    }
    const place = () => {
      if (trigger.current === null || list.current === null) return;
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      setStyle(placeMenu(trigger.current.getBoundingClientRect(), list.current.getBoundingClientRect(), viewport, "top-start"));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [isOpen, trigger, list]);
  return style;
}

/**
 * The sidebar's footer row: avatar (the display name), name, role, an up-down chevron. the name over the
 * email, a separator, Settings, Log out in red; it closes on Escape, on a click outside and on a choice. The
 * shared login shows its own name and no email.
 */
export function SidebarUser({ actor, settingsHref, onLogOut }: SidebarUserProps) {
  const logOutForm = useRef<HTMLFormElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [isOpen, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const style = useUserMenuStyle(isOpen, trigger, list);
  useDismiss(root, isOpen, close);
  useEffect(() => {
    if (isOpen) menuItems(list.current)[0]?.focus();
  }, [isOpen]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") return trigger.current?.focus();
    const items = menuItems(list.current);
    const next = nextFocusIndex(items.indexOf(document.activeElement as HTMLElement), items.length, event.key);
    if (next === null) return;
    event.preventDefault();
    items[next]?.focus();
  };
  const logOut = () => {
    setOpen(false);
    logOutForm.current?.requestSubmit();
  };
  const email = actor.email ?? null;

  return (
    <div className="admin-user">
      <div className="ui-menu ui-menu--custom" ref={root}>
        <button ref={trigger} type="button" className="admin-user-row" aria-haspopup="menu" aria-expanded={isOpen} aria-label={SHELL_TEXT.account(actor.name)} title={actor.name} onClick={() => setOpen(!isOpen)}>
          <Avatar initials={displayNameOf(actor)} />
          <span className="admin-user-text">
            <span className="admin-user-name">{actor.name}</span>
            <span className="admin-user-role">{actor.role}</span>
          </span>
          <ChevronsUpDownIcon />
        </button>
        {isOpen ? (
          <div className="ui-menu-list ui-menu-list--fixed user-menu" role="menu" aria-label={SHELL_TEXT.account(actor.name)} ref={list} onKeyDown={onKeyDown} style={style}>
            <div className="user-menu-who">
              <span className="user-menu-name">{actor.name}</span>
              {email === null ? null : <span className="user-menu-email">{email}</span>}
            </div>
            <div className="ui-menu-separator" role="separator" />
            <Link role="menuitem" href={settingsHref} className="ui-menu-item" onClick={close}><SettingsIcon /><span className="ui-menu-text">{SHELL_TEXT.settings}</span></Link>
            <button type="button" role="menuitem" className="ui-menu-item ui-menu-item--danger" onClick={logOut}><LogOutIcon /><span className="ui-menu-text">{SHELL_TEXT.logOut}</span></button>
          </div>
        ) : null}
      </div>
      <form ref={logOutForm} action={onLogOut} className="admin-logout-form" />
    </div>
  );
}
