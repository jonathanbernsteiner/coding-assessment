"use client";

import type { InputHTMLAttributes, KeyboardEvent } from "react";
import { classNames } from "./class-names.ts";
import { CloseIcon, SearchIcon } from "./icons.tsx";

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange" | "value"> {
  /** Read by screen readers; the placeholder says it to everyone else. */
  readonly label: string;
  readonly value: string;
  readonly onSearch: (query: string) => void;
}

const CLEAR_LABEL = "Clear search";

export function SearchInput({ label, value, onSearch, className, onKeyDown, ...rest }: SearchInputProps) {
  const clearOnEscape = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (event.key !== "Escape" || value === "") return;
    // Clears the box only; a dialog or menu around it stays open.
    event.preventDefault();
    event.stopPropagation();
    onSearch("");
  };
  return (
    <span className={classNames("ui-search", className)}>
      <SearchIcon />
      <input {...rest} type="search" className="ui-input ui-search-input" aria-label={label} value={value} onChange={(event) => onSearch(event.target.value)} onKeyDown={clearOnEscape} />
      {value === "" ? null : (
        <button type="button" className="ui-search-clear" aria-label={CLEAR_LABEL} title={CLEAR_LABEL} onMouseDown={(event) => event.preventDefault()} onClick={() => onSearch("")}>
          <CloseIcon />
        </button>
      )}
    </span>
  );
}
