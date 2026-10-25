"use client";

import type { FilterSelection } from "../admin/ui/filter-state.ts";
import { chosenLabelsOf, clearedSelection, type FilterGroup } from "./filter-model.ts";
import { XIcon } from "./filter-icons.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface ActiveFiltersProps {
  readonly groups: readonly FilterGroup[];
  readonly selection: FilterSelection;
  readonly onChange: (next: FilterSelection) => void;
}

export function ActiveFilters({ groups, selection, onChange }: ActiveFiltersProps) {
  const active = groups.map((group) => ({ group, labels: chosenLabelsOf(group, selection) })).filter(({ labels }) => labels.length > 0);
  if (active.length === 0) return null;
  return (
    <div className="submissions-active-filters" role="group" aria-label={TEXT.activeFilters}>
      {active.map(({ group, labels }) => (
        <span key={group.id} className="submissions-active-chip">
          <span className="submissions-active-subject">
            {group.icon}
            {group.label}
          </span>
          <span className="submissions-active-operator">{labels.length === 1 ? TEXT.operatorIs : TEXT.operatorIsAnyOf}</span>
          <span className="submissions-active-value" title={labels.join(", ")}>
            {labels.join(", ")}
          </span>
          <button type="button" className="submissions-active-remove" aria-label={TEXT.removeFilter(group.label)} onClick={() => onChange({ ...selection, [group.id]: [] })}>
            <XIcon />
          </button>
        </span>
      ))}
      <button type="button" className="ui-text-button submissions-clear-all" onClick={() => onChange(clearedSelection(groups))}>
        {TEXT.clearAll}
      </button>
    </div>
  );
}
