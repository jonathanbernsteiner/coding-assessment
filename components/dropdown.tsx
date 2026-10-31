"use client";

import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { nextFocusIndex } from "./admin/ui/menu-focus.ts";
import { useDismiss } from "./admin/ui/use-dismiss.ts";
import { CheckIcon, ChevronDownIcon } from "./icons.tsx";
import "./dropdown.css";

export interface DropdownOption<T extends string> {
  readonly id: T;
  readonly label: string;
}

interface DropdownProps<T extends string> {
  readonly label: string;
  readonly options: readonly DropdownOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly disabled?: boolean;
  readonly title?: string;
  /** Extra class on the hidden native select (the mic picker's `mic-select`). */
  readonly nativeClassName?: string;
}

const optionButtons = (list: HTMLElement | null) => (list === null ? [] : [...list.querySelectorAll<HTMLButtonElement>('[role="option"]')]);

/**
 * The candidate side's dropdown (editor, OS, microphone) in the admin Select's look: a trigger in the
 * input look, a list in the menu look with a check before the current item; never the system's popup.
 * A native select stays underneath for the accessibility tree and UI tests, kept in sync.
 */
export function Dropdown<T extends string>({ label, options, value, onChange, disabled = false, title, nativeClassName }: DropdownProps<T>) {
  const [isOpen, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();
  useDismiss(root, isOpen, () => setOpen(false));
  const current = options.find((option) => option.id === value) ?? options[0] ?? null;

  useEffect(() => {
    if (!isOpen) return;
    const buttons = optionButtons(list.current);
    (buttons.find((button) => button.getAttribute("aria-selected") === "true") ?? buttons[0])?.focus();
  }, [isOpen]);

  const choose = (picked: string) => {
    const option = options.find(({ id }) => id === picked);
    if (option !== undefined && option.id !== value) onChange(option.id);
  };
  const pick = (picked: string) => {
    setOpen(false);
    trigger.current?.focus();
    choose(picked);
  };
  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === " " || (event.key === "Enter" && !isOpen)) {
      event.preventDefault();
      setOpen(true);
    }
  };
  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" || event.key === "Tab") {
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    const buttons = optionButtons(list.current);
    const next = nextFocusIndex(buttons.indexOf(document.activeElement as HTMLButtonElement), buttons.length, event.key);
    if (next === null) return;
    event.preventDefault();
    buttons[next]?.focus();
  };

  return (
    <span className="dropdown" ref={root}>
      <select className={["dropdown-native", nativeClassName].filter(Boolean).join(" ")} aria-label={label} value={current?.id ?? ""} disabled={disabled} tabIndex={-1} onChange={(event) => choose(event.target.value)}>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <button
        ref={trigger}
        type="button"
        className="dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        aria-label={current === null ? label : `${label}: ${current.label}`}
        disabled={disabled}
        title={title}
        onClick={() => setOpen(!isOpen)}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="dropdown-value">{current?.label ?? ""}</span>
        <ChevronDownIcon />
      </button>
      {isOpen ? (
        <div id={listId} className="dropdown-list" role="listbox" aria-label={label} ref={list} onKeyDown={onListKeyDown}>
          {options.map((option) => (
            <button key={option.id} type="button" role="option" aria-selected={option.id === current?.id} className="dropdown-option" title={option.label} onClick={() => pick(option.id)}>
              <span className="dropdown-check">{option.id === current?.id ? <CheckIcon /> : null}</span>
              <span className="dropdown-option-label">{option.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
}
