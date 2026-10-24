"use client";

import { useCallback, useRef, useState } from "react";
import { Button } from "./button.tsx";
import { activeFilterCount, type FilterSelection, toggleFilter } from "./filter-state.ts";
import { FilterIcon } from "./icons.tsx";
import { useDismiss } from "./use-dismiss.ts";

export interface FilterOption {
  readonly value: string;
  readonly label: string;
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

const CLEAR_LABEL = "Clear";

function GroupBoxes({ group, selection, onChange }: { readonly group: FilterGroup; readonly selection: FilterSelection; readonly onChange: (next: FilterSelection) => void }) {
  const ticked = selection[group.id] ?? [];
  return (
    <fieldset className="ui-filter-group">
      <legend>{group.label}</legend>
      {group.options.map((option) => (
        <label key={option.value} className="ui-filter-option">
          <input type="checkbox" checked={ticked.includes(option.value)} onChange={() => onChange(toggleFilter(selection, group.id, option.value))} />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

/** "Filter" with the number of ticked values; opens a panel of tick boxes per group and a Clear button. */
export function FilterMenu({ groups, selection, onChange, label = "Filter" }: FilterMenuProps) {
  const [isOpen, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, isOpen, close);
  const count = activeFilterCount(selection);
  const cleared = Object.fromEntries(groups.map((group) => [group.id, [] as readonly string[]]));

  return (
    <div className="ui-filter" ref={root}>
      <Button icon={<FilterIcon />} aria-haspopup="dialog" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
        {label}
        {count === 0 ? null : <span className="ui-filter-count">{count}</span>}
      </Button>
      {isOpen ? (
        <div className="ui-filter-panel" role="dialog" aria-label={label}>
          {groups.map((group) => (
            <GroupBoxes key={group.id} group={group} selection={selection} onChange={onChange} />
          ))}
          {count === 0 ? null : (
            <Button variant="ghost" size="sm" onClick={() => onChange(cleared)}>
              {CLEAR_LABEL}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
