"use client";

import type { InputHTMLAttributes } from "react";
import { classNames } from "./class-names.ts";
import { SearchIcon } from "./icons.tsx";

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  /** Read by screen readers; the placeholder says it to everyone else. */
  readonly label: string;
  readonly onSearch?: (query: string) => void;
}

/** A 28 px toolbar search box with a magnifier, e.g. "Search by name or email". Controlled or plain form field. */
export function SearchInput({ label, onSearch, className, ...rest }: SearchInputProps) {
  return (
    <span className={classNames("ui-search", className)}>
      <SearchIcon />
      <input {...rest} type="search" className="ui-input ui-search-input" aria-label={label} onChange={(event) => onSearch?.(event.target.value)} />
    </span>
  );
}
