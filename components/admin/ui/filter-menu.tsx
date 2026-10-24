"use client";

import { type ReactNode, useCallback, useRef, useState } from "react";
import { Button } from "./button.tsx";
import { activeFilterCount, type FilterSelection, toggleFilter } from "./filter-state.ts";
import { FilterIcon, SearchIcon } from "./icons.tsx";
import { useDismiss } from "./use-dismiss.ts";

export interface FilterOption {
  readonly value: string;
  readonly label: string;
  /** A 16 px icon before the label. */
  readonly icon?: ReactNode;
}

export interface FilterGroup {
  readonly id: string;
  readonly label: string;
  readonly options: readonly FilterOption[];
}

interface FilterMenuProps {
  readonly groups: readonly FilterGroup[];
  readonly selection: FilterSelection;
  readonly onChange: (next: FilterSelection) => void;
  readonly label?: string;
}

const FILTER_TEXT = { clear: "Clear", done: "Done", search: "Search filters", searchPlaceholder: "Search for a filter" } as const;
/** Fewer options than this and the popover needs no search field. */
const SEARCH_FROM_OPTIONS = 8;

/** The groups with only the options whose label contains the search, groups left empty dropped. */
function filteredGroups(groups: readonly FilterGroup[], search: string): readonly FilterGroup[] {
  const needle = search.trim().toLowerCase();
  if (needle === "") return groups;
  return groups.map((group) => ({ ...group, options: group.options.filter((option) => option.label.toLowerCase().includes(needle)) })).filter((group) => group.options.length > 0);
}

interface GroupBoxesProps {
  readonly group: FilterGroup;
  readonly selection: FilterSelection;
  readonly onChange: (next: FilterSelection) => void;
}

function GroupBoxes({ group, selection, onChange }: GroupBoxesProps) {
  const ticked = selection[group.id] ?? [];
  return (
    <fieldset className="ui-filter-group">
      <legend>{group.label}</legend>
      {group.options.map((option) => (
        <label key={option.value} className="ui-filter-option">
          <input type="checkbox" checked={ticked.includes(option.value)} onChange={() => onChange(toggleFilter(selection, group.id, option.value))} />
          {option.icon}
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

/** "Filter" with the number of ticked values; opens the popover of tick boxes per group, Clear and Done. */
export function FilterMenu({ groups, selection, onChange, label = "Filter" }: FilterMenuProps) {
  const [isOpen, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, isOpen, close);
  const count = activeFilterCount(selection);
  const cleared = Object.fromEntries(groups.map((group) => [group.id, [] as readonly string[]]));
  const hasSearch = groups.reduce((total, group) => total + group.options.length, 0) >= SEARCH_FROM_OPTIONS;

  return (
    <div className="ui-filter" ref={root}>
      <Button className="ui-filter-button" variant="ghost" size="sm" icon={<FilterIcon />} aria-haspopup="dialog" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
        {label}
        {count === 0 ? null : <span className="ui-filter-count">{count}</span>}
      </Button>
      {isOpen ? (
        <div className="ui-filter-panel" role="dialog" aria-label={label}>
          {hasSearch ? (
            <span className="ui-filter-search">
              <SearchIcon />
              <input type="search" value={search} aria-label={FILTER_TEXT.search} placeholder={FILTER_TEXT.searchPlaceholder} onChange={(event) => setSearch(event.target.value)} autoFocus />
            </span>
          ) : null}
          {filteredGroups(groups, search).map((group) => (
            <GroupBoxes key={group.id} group={group} selection={selection} onChange={onChange} />
          ))}
          <div className="ui-filter-footer">
            <button type="button" className="ui-text-button" disabled={count === 0} onClick={() => onChange(cleared)}>
              {FILTER_TEXT.clear}
            </button>
            <button type="button" className="ui-text-button ui-text-button--strong" onClick={close}>
              {FILTER_TEXT.done}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
