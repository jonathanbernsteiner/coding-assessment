"use client";

import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { classNames } from "./class-names.ts";
import { CheckIcon, ChevronDownIcon } from "./icons.tsx";
import { nextFocusIndex } from "./menu-focus.ts";
import { optionsOfChildren, optionStartingWith, type SelectOption, selectedOption } from "./select-options.ts";
import { useAnchoredPosition } from "./use-anchored-position.ts";
import { useDismiss } from "./use-dismiss.ts";

/** What `onChange` gets: the shape of a native change event's target, so `event.target.value` keeps working. */
export interface SelectChangeEvent {
  readonly target: { readonly value: string; readonly name: string };
}

export interface SelectProps {
  readonly name?: string;
  /** Controlled: the stored value. */
  readonly value?: string;
  /** Uncontrolled: the value to start with. */
  readonly defaultValue?: string;
  readonly onChange?: (event: SelectChangeEvent) => void;
  /** The choices; or give `<option>` children as with a native select. */
  readonly options?: readonly SelectOption[];
  readonly children?: ReactNode;
  readonly "aria-label"?: string;
  readonly id?: string;
  readonly disabled?: boolean;
  readonly required?: boolean;
  readonly className?: string;
  /** sm: a 32 px trigger for toolbars and table footers. */
  readonly size?: "md" | "sm";
  /** Sends the form the select sits in (a GET filter form) as soon as a choice is made. */
  readonly submitOnChange?: boolean;
  /** The plain `<select>` for the few forms that must work without JavaScript. */
  readonly native?: boolean;
  /**
   * Shown muted in the trigger while the value is none of the options ("Pick a role"); it is never an option
   * itself, so it cannot be picked or ticked (Chrome walk 3, #28). Without it, the first enabled option shows.
   */
  readonly placeholder?: string;
}

/** How long the letters typed stay one search before a new one starts. */
const TYPE_AHEAD_RESET_MS = 700;

function optionItems(list: HTMLElement | null): readonly HTMLButtonElement[] {
  return list === null ? [] : [...list.querySelectorAll<HTMLButtonElement>('[role="option"]:not(:disabled)')];
}

interface NativeSelectProps extends Omit<SelectProps, "native" | "options" | "size" | "submitOnChange" | "onChange"> {
  readonly options: readonly SelectOption[];
  readonly onChange?: (event: SelectChangeEvent) => void;
}

function NativeSelect({ options, className, children, onChange, placeholder, ...rest }: NativeSelectProps) {
  return (
    <select {...rest} className={classNames("ui-input", "ui-select-native", className)} onChange={onChange === undefined ? undefined : (event) => onChange({ target: { value: event.target.value, name: event.target.name } })}>
      {placeholder === undefined ? null : <option value="" disabled hidden>{placeholder}</option>}
      {children ??
        options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.isDisabled}>
            {option.label}
          </option>
        ))}
    </select>
  );
}

interface OptionButtonProps {
  readonly option: SelectOption;
  readonly index: number;
  readonly isSelected: boolean;
  readonly onPick: (value: string) => void;
}

function OptionButton({ option, index, isSelected, onPick }: OptionButtonProps) {
  return (
    <button type="button" role="option" data-index={index} aria-selected={isSelected} disabled={option.isDisabled} className="ui-select-option" onClick={() => onPick(option.value)}>
      <span className="ui-select-check">{isSelected ? <CheckIcon /> : null}</span>
      {option.label}
    </button>
  );
}

export function Select(props: SelectProps) {
  const { name = "", value, defaultValue, onChange, options: given, children, disabled = false, required, className, size = "md", submitOnChange = false, native = false, id, placeholder } = props;
  const options = given ?? optionsOfChildren(children);
  const [isOpen, setOpen] = useState(false);
  /** The trigger's width when the list opened: the list's least width. */
  const [listWidth, setListWidth] = useState(0);
  const [ownValue, setOwnValue] = useState(defaultValue);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const typed = useRef({ letters: "", at: 0 });
  const listId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, isOpen, close);
  const position = useAnchoredPosition(isOpen, "bottom-start", trigger, list);
  const isPlaced = position !== null;

  const isPlaceholder = placeholder !== undefined && !options.some((option) => option.value === (value ?? ownValue));
  const current = isPlaceholder ? null : selectedOption(options, value ?? ownValue);
  const currentIndex = current === null ? -1 : options.indexOf(current);

  // Focus waits for the placement: the list is hidden for its first frame, and a hidden option takes no focus.
  useEffect(() => {
    if (!isPlaced) return;
    const items = optionItems(list.current);
    (items.find((item) => item.getAttribute("aria-selected") === "true") ?? items[0])?.focus();
  }, [isPlaced]);

  if (native) return <NativeSelect {...props} name={name} options={options} />;

  const toggle = (next: boolean) => {
    if (next) setListWidth(trigger.current?.offsetWidth ?? 0);
    setOpen(next);
  };

  const pick = (next: string) => {
    setOpen(false);
    trigger.current?.focus();
    if (next === current?.value) return;
    if (value === undefined) setOwnValue(next);
    onChange?.({ target: { value: next, name } });
    if (submitOnChange) {
      // The hidden input carries the new value by the time the form reads it: React flushes state before submit.
      queueMicrotask(() => trigger.current?.form?.requestSubmit());
    }
  };

  const focusOption = (index: number) => list.current?.querySelector<HTMLButtonElement>(`[data-index="${index}"]`)?.focus();

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || (event.key === "Enter" && !isOpen) || event.key === " ") {
      event.preventDefault();
      toggle(true);
    }
  };

  /** Letters typed in a row jump to the next option starting with them; a pause starts a new word. */
  const typeAhead = (key: string) => {
    const now = Date.now();
    const letters = now - typed.current.at > TYPE_AHEAD_RESET_MS ? key : typed.current.letters + key;
    typed.current = { letters, at: now };
    const focused = Number((document.activeElement as HTMLElement | null)?.dataset.index ?? currentIndex);
    const match = optionStartingWith(options, letters, Number.isNaN(focused) ? currentIndex : focused);
    if (match !== null) focusOption(match);
  };

  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" || event.key === "Tab") {
      // Escape closes the list alone: without this a native <dialog> around the select closes on the same key.
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
      }
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    const items = optionItems(list.current);
    const next = nextFocusIndex(items.indexOf(document.activeElement as HTMLButtonElement), items.length, event.key);
    if (next !== null) {
      event.preventDefault();
      items[next]?.focus();
      return;
    }
    if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) typeAhead(event.key);
  };

  return (
    <div className={classNames("ui-select", size === "sm" && "ui-select--sm", className)} ref={root}>
      {name === "" ? null : <input type="hidden" name={name} value={current?.value ?? ""} required={required} />}
      <button
        ref={trigger}
        id={id}
        type="button"
        className="ui-input ui-select-trigger"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        aria-label={props["aria-label"]}
        disabled={disabled}
        onClick={() => toggle(!isOpen)}
        onKeyDown={onTriggerKeyDown}
      >
        <span className={classNames("ui-select-value", isPlaceholder && "ui-select-value--placeholder")}>{current?.label ?? placeholder ?? ""}</span>
        <ChevronDownIcon />
      </button>
      {isOpen ? (
        <div
          id={listId}
          className="ui-select-list ui-menu-list--fixed"
          role="listbox"
          aria-label={props["aria-label"]}
          ref={list}
          onKeyDown={onListKeyDown}
          style={{ minWidth: listWidth, ...(position ?? { visibility: "hidden" }) }}
        >
          {options.map((option, index) => (
            <OptionButton key={option.value} option={option} index={index} isSelected={option.value === current?.value} onPick={pick} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
