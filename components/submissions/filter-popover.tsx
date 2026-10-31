"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../admin/ui/button.tsx";
import { classNames } from "../admin/ui/class-names.ts";
import { activeFilterCount, type FilterSelection } from "../admin/ui/filter-state.ts";
import { FilterIcon, SearchIcon } from "../admin/ui/icons.tsx";
import { useDismiss } from "../admin/ui/use-dismiss.ts";
import { chooseValue, clearedSelection, type FilterGroup, type FilterOption, isChosen, isRadioGroup, searchGroups } from "./filter-model.ts";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface ValueRowProps {
  readonly group: FilterGroup;
  readonly option: FilterOption;
  readonly selection: FilterSelection;
  readonly onChange: (next: FilterSelection) => void;
}

/** One value: a tick box (a round mark where the field offers its default, "Any time") and its label; a click ticks or unticks it at once. */
function ValueRow({ group, option, selection, onChange }: ValueRowProps) {
  const isRadio = isRadioGroup(group);
  return (
    <label className="submissions-filter-value">
      <input
        type={isRadio ? "radio" : "checkbox"}
        name={isRadio ? `submissions-filter-${group.id}` : undefined}
        className={classNames("submissions-filter-mark", isRadio && "is-round")}
        checked={isChosen(group, selection, option.value)}
        onChange={() => onChange(chooseValue(group, selection, option.value))}
      />
      <span className="submissions-filter-text">{option.label}</span>
    </label>
  );
}

interface SectionProps {
  readonly group: FilterGroup;
  readonly selection: FilterSelection;
  readonly onChange: (next: FilterSelection) => void;
}

/** One field as a headed section: its name in small capitals, then every value to tick. */
function Section({ group, selection, onChange }: SectionProps) {
  const headingId = `submissions-filter-${group.id}-title`;
  return (
    <section className="submissions-filter-section" role="group" aria-labelledby={headingId}>
      <h3 className="submissions-filter-section-title" id={headingId}>{group.label}</h3>
      {group.options.map((option) => (
        <ValueRow key={option.value} group={group} option={option} selection={selection} onChange={onChange} />
      ))}
    </section>
  );
}

interface FilterPopoverProps {
  readonly groups: readonly FilterGroup[];
  /** Ticked values per field id; a single choice field holds its one value, or nothing for its default. */
  readonly selection: FilterSelection;
  readonly onChange: (next: FilterSelection) => void;
}

/**
 * "Filter" with a count pill. Its popover is flat: every field open at once as a headed section of tick boxes, Assessment, Role, Status, Decision, Date
 * range, Reviewer and Needs a nudge, only the values that occur, scrolling inside; "Search for a filter" narrows the
 * values; the foot holds Clear (off while nothing is set) and Done. What is ticked shows as chips under the toolbar.
 */
export function FilterPopover({ groups, selection, onChange }: FilterPopoverProps) {
  const [isOpen, setOpen] = useState(false);
  const [needle, setNeedle] = useState("");
  const [isRightAligned, setRightAligned] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    setNeedle("");
  }, []);
  useDismiss(root, isOpen, close);

  useLayoutEffect(() => {
    if (!isOpen || panel.current === null) return;
    setRightAligned(panel.current.getBoundingClientRect().right > window.innerWidth);
  }, [isOpen]);

  const count = activeFilterCount(selection);
  const shown = searchGroups(groups, needle);

  return (
    <div className="submissions-filter" ref={root}>
      <Button variant="ghost" size="sm" className="submissions-filter-button" icon={<FilterIcon />} aria-haspopup="dialog" aria-expanded={isOpen} onClick={() => (isOpen ? close() : setOpen(true))}>
        {TEXT.filter}
        {count === 0 ? null : <span className="submissions-count-pill">{count}</span>}
      </Button>
      {isOpen ? (
        <div className={classNames("submissions-filter-panel", isRightAligned && "is-right")} role="dialog" aria-label={TEXT.filter} ref={panel}>
          <label className="submissions-filter-search">
            <SearchIcon />
            <input type="search" value={needle} placeholder={TEXT.searchFilters} aria-label={TEXT.searchFilters} onChange={(event) => setNeedle(event.target.value)} />
          </label>
          <div className="submissions-filter-sections">
            {shown.length === 0 ? <p className="submissions-filter-empty">{TEXT.noFilterMatch}</p> : null}
            {shown.map((group) => (
              <Section key={group.id} group={group} selection={selection} onChange={onChange} />
            ))}
          </div>
          <div className="submissions-filter-footer">
            <button type="button" className="ui-text-button" disabled={count === 0} onClick={() => onChange(clearedSelection(groups))}>
              {TEXT.clear}
            </button>
            <button type="button" className="ui-text-button ui-text-button--strong" onClick={close}>
              {TEXT.done}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
