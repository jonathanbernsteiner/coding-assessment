"use client";

import { type KeyboardEvent, useCallback, useId, useRef, useState } from "react";
import { addChoice, choicesMatching, isNewChoice, toggleChoice } from "../../../lib/roles/choices.ts";
import { PlusIcon } from "../board/board-icons.tsx";
import { CheckIcon, ChevronDownIcon, SearchIcon } from "../ui/icons.tsx";
import { useAnchoredPosition } from "../ui/use-anchored-position.ts";
import { useDismiss } from "../ui/use-dismiss.ts";
import { ROLE_TEXT } from "./texts.ts";

interface ChoicePickerProps {
  /** The field's name for screen readers: "Team", "Location". */
  readonly label: string;
  readonly id?: string;
  /** What can be picked: the fixed list and every value a role already uses. */
  readonly options: readonly string[];
  readonly value: readonly string[];
  /** Tick boxes and Done (Location); one pick that closes the list (Team). */
  readonly isMultiple: boolean;
  readonly onChange: (next: readonly string[]) => void;
}

const MIN_PANEL_WIDTH = 240;

/**
 * A search on top that also takes a new value ("Find one or add your own…"), the
 * options as tick boxes or as a single pick, and an "Add" row for a value nobody used yet. Never the
 * system's popup.
 */
export function ChoicePicker({ label, id, options, value, isMultiple, onChange }: ChoicePickerProps) {
  const [isOpen, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [panelWidth, setPanelWidth] = useState(MIN_PANEL_WIDTH);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const listId = useId();
  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
  }, []);
  useDismiss(root, isOpen, close);
  const position = useAnchoredPosition(isOpen, "bottom-start", trigger, panel);
  const shown = choicesMatching([...new Set([...options, ...value])], query);
  const canAdd = isNewChoice([...options, ...value], query);

  const open = () => {
    setPanelWidth(Math.max(MIN_PANEL_WIDTH, trigger.current?.offsetWidth ?? 0));
    setOpen(true);
  };
  const pick = (choice: string) => {
    if (isMultiple) {
      onChange(toggleChoice(value, choice));
      setQuery("");
      return;
    }
    onChange([choice]);
    close();
    trigger.current?.focus();
  };
  const add = () => {
    if (!canAdd) return;
    if (isMultiple) {
      onChange(addChoice(value, query));
      setQuery("");
      return;
    }
    onChange([query.trim()]);
    close();
    trigger.current?.focus();
  };
  /**
   * Escape anywhere in the open panel (the search, a tick box, Done) closes the picker alone: the
   * native <dialog> around it (New role) would close on the same key and lose what was typed.
   */
  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
    trigger.current?.focus();
  };
  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const exact = shown.find((choice) => choice.toLowerCase() === query.trim().toLowerCase());
    if (exact !== undefined) pick(exact);
    else add();
  };

  return (
    <div className="role-picker" ref={root}>
      <button
        ref={trigger}
        id={id}
        type="button"
        className="ui-input ui-select-trigger role-picker-trigger"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        onClick={() => (isOpen ? close() : open())}
      >
        <span className="ui-select-value">{value.length === 0 ? ROLE_TEXT.pickerEmpty : value.join(", ")}</span>
        <ChevronDownIcon />
      </button>
      {isOpen ? (
        <div id={listId} ref={panel} className="ui-filter-panel ui-menu-list--fixed role-picker-panel" role="dialog" aria-label={label} onKeyDown={onPanelKeyDown} style={{ width: panelWidth, ...(position ?? { visibility: "hidden" }) }}>
          <span className="ui-filter-search">
            <SearchIcon />
            <input type="search" value={query} aria-label={ROLE_TEXT.pickerSearch(label)} placeholder={ROLE_TEXT.pickerPlaceholder} autoFocus onChange={(event) => setQuery(event.target.value)} onKeyDown={onSearchKeyDown} />
          </span>
          <div className="role-picker-options">
            {shown.map((choice) =>
              isMultiple ? (
                <label key={choice} className="ui-filter-option">
                  <input type="checkbox" checked={value.includes(choice)} onChange={() => pick(choice)} />
                  {choice}
                </label>
              ) : (
                <button key={choice} type="button" className="ui-select-option" aria-pressed={value.includes(choice)} onClick={() => pick(choice)}>
                  <span className="ui-select-check">{value.includes(choice) ? <CheckIcon /> : null}</span>
                  {choice}
                </button>
              ),
            )}
            {canAdd ? (
              <button type="button" className="ui-select-option role-picker-add" onClick={add}>
                <PlusIcon />
                {ROLE_TEXT.pickerAdd(query.trim())}
              </button>
            ) : null}
            {shown.length === 0 && !canAdd ? <p className="role-picker-empty">{ROLE_TEXT.pickerNone}</p> : null}
          </div>
          {isMultiple ? (
            <div className="ui-filter-footer">
              <span className="role-picker-count">{ROLE_TEXT.pickerCount(value.length)}</span>
              <button type="button" className="ui-text-button ui-text-button--strong" onClick={close}>
                {ROLE_TEXT.pickerDone}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
