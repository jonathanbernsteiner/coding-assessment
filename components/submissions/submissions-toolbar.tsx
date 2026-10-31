"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useOptimistic, useTransition } from "react";
import { type ListLocation, listHref } from "../../lib/submissions/location.ts";
import { FINE_FILTERS, WITHDRAWN_FILTER } from "../../lib/admin/status-filter.ts";
import { FLAG_LABELS } from "../../lib/submissions/texts.ts";
import { DATE_RANGE_KEYS, type DateRange, DECISION_FILTERS, DEFAULT_QUERY, type Flag, FLAGS, isDecisionFilter, isStatusFilter, type SubmissionsQuery } from "../../lib/submissions/params.ts";
import type { FilterSelection } from "../admin/ui/filter-state.ts";
import { CircleCheckIcon, RolesIcon } from "../admin/ui/icons.tsx";
import { SearchInput } from "../admin/ui/search-input.tsx";
import { ActiveFilters } from "./active-filters.tsx";
import { CalendarIcon, ChallengeIcon, NudgeIcon, ReviewerIcon, StatusIcon } from "./filter-icons.tsx";
import type { FilterGroup, FilterOption } from "./filter-model.ts";
import { FilterPopover } from "./filter-popover.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";
import { useLiveSearch } from "./use-live-search.ts";
import { isTile, TILE_LABELS, TILE_STATUSES, TILES } from "../../lib/submissions/tiles.ts";

const DATE_GROUP_ID = "date";
const FLAG_GROUP_ID = "flag";
const ANYONE = "any";

/** What the popover offers besides the fixed decisions and date ranges: read by the page from the stores and the rows. */
export interface FilterChoices {
  readonly challenges: readonly FilterOption[];
  readonly roles: readonly FilterOption[];
  /** Only the statuses that occur, Withdrawn last when anyone is. */
  readonly statuses: readonly FilterOption[];
  readonly reviewers: readonly FilterOption[];
}

const DECISION_GROUP: FilterGroup = { id: "decision", label: TEXT.groups.decision, icon: <CircleCheckIcon />, options: DECISION_FILTERS.map((decision) => ({ value: decision, label: TEXT.decisions[decision] })) };
const DATE_GROUP: FilterGroup = {
  id: DATE_GROUP_ID,
  label: TEXT.groups.date,
  icon: <CalendarIcon />,
  options: DATE_RANGE_KEYS.map((range) => ({ value: range, label: TEXT.dateRanges[range] })),
  single: { defaultValue: DEFAULT_QUERY.date },
};

/** Deadline < 24h and Stale > 5d as tick boxes, one at a time, a second click unticks. */
const FLAG_GROUP: FilterGroup = {
  id: FLAG_GROUP_ID,
  label: TEXT.groups.flag,
  icon: <NudgeIcon />,
  options: FLAGS.map((flag) => ({ value: flag, label: FLAG_LABELS[flag] })),
  single: { defaultValue: ANYONE },
};

/**
 * The Status field says the four statuses of the tiles: Not started holds
 * In progress, as its tile does; then the fine states no chip names any more, Video missing, Awaiting invite and
 * Withdrawn (the only way to show the withdrawn). Only what occurs.
 */
function statusOptionsOf(present: readonly FilterOption[]): readonly FilterOption[] {
  const values = new Set(present.map((option) => (option.value === "in_progress" ? "not_started" : option.value)));
  const statuses = TILES.filter((tile) => tile !== "all" && values.has(tile)).map((tile) => ({ value: tile, label: TILE_LABELS[tile] }));
  const fine: readonly string[] = [...FINE_FILTERS, WITHDRAWN_FILTER];
  return [...statuses, ...present.filter((option) => fine.includes(option.value))];
}

/** The order: what was taken (challenge, role), where it stands (status, decision), when, and who reviewed, then who needs a nudge. Empty groups are left out. */
function groupsOf(choices: FilterChoices): readonly FilterGroup[] {
  const listed: readonly FilterGroup[] = [
    { id: "challenge", label: TEXT.groups.challenge, icon: <ChallengeIcon />, options: choices.challenges },
    { id: "role", label: TEXT.groups.role, icon: <RolesIcon />, options: choices.roles },
    { id: "status", label: TEXT.groups.status, icon: <StatusIcon />, options: statusOptionsOf(choices.statuses) },
    DECISION_GROUP,
    DATE_GROUP,
    { id: "reviewer", label: TEXT.groups.reviewer, icon: <ReviewerIcon />, options: choices.reviewers },
    FLAG_GROUP,
  ];
  return listed.filter((group) => group.options.length > 0);
}

const isDateRange = (value: string): value is DateRange => (DATE_RANGE_KEYS as readonly string[]).includes(value);
const isFlag = (value: string): value is Flag => (FLAGS as readonly string[]).includes(value);

/** The popover's ticks as query fields; values the page does not know are dropped (the server checks again). */
function filtersOf(selection: FilterSelection): Pick<SubmissionsQuery, "challenge" | "role" | "status" | "decision" | "reviewer" | "date" | "flag"> {
  const date = selection[DATE_GROUP_ID]?.[0];
  const flag = selection[FLAG_GROUP_ID]?.[0];
  return {
    challenge: selection.challenge ?? [],
    role: selection.role ?? [],
    // A ticked status is its tile's ticks: Not started is Not started and In progress (one status state with the tiles).
    status: (selection.status ?? []).flatMap((value): readonly string[] => (isTile(value) ? TILE_STATUSES[value] : [value])).filter(isStatusFilter),
    decision: (selection.decision ?? []).filter(isDecisionFilter),
    reviewer: selection.reviewer ?? [],
    date: date !== undefined && isDateRange(date) ? date : DEFAULT_QUERY.date,
    flag: flag !== undefined && isFlag(flag) ? flag : null,
  };
}

/** The query's filters as the popover's ticks; the default date range is no tick. */
const selectionOf = (query: SubmissionsQuery): FilterSelection => ({
  challenge: query.challenge,
  role: query.role,
  status: [...new Set(query.status.map((status) => (status === "in_progress" ? "not_started" : status)))],
  decision: query.decision,
  [DATE_GROUP_ID]: query.date === DEFAULT_QUERY.date ? [] : [query.date],
  reviewer: query.reviewer,
  [FLAG_GROUP_ID]: query.flag === null ? [] : [query.flag],
});

interface SubmissionsToolbarProps {
  /** Where the list lives: its links stay there (the Submissions page or an assessment's tab). */
  readonly location: ListLocation;
  readonly query: SubmissionsQuery;
  readonly choices: FilterChoices;
  /** Labelled buttons at the row's right end: Export CSV, and Remind on an assessment's tab. */
  readonly end?: ReactNode;
}

/**
 * Find a candidate, then Filter; the ticked filters as a band of chips under it. Each change replaces
 * the URL and goes back to page 1; the controls show it at once, before the new rows arrive.
 */
export function SubmissionsToolbar({ location, query, choices, end }: SubmissionsToolbarProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(query);
  const go = (changes: Partial<SubmissionsQuery>) =>
    startTransition(() => {
      const next = { ...shown, ...changes, page: 1 };
      setShown(next);
      router.replace(listHref(location, next), { scroll: false });
    });
  const search = useLiveSearch(query.q, (q) => go({ q }));
  const groups = groupsOf(choices);
  const selection = selectionOf(shown);
  const apply = (next: FilterSelection) => go(filtersOf(next));

  return (
    <div className="submissions-toolbar" role="search" aria-busy={isPending || undefined}>
      <div className="submissions-toolbar-row">
        <SearchInput label={TEXT.search} placeholder={TEXT.search} value={search.text} onSearch={search.setText} className="submissions-search" />
        <FilterPopover groups={groups} selection={selection} onChange={apply} />
        {end === undefined ? null : <div className="submissions-toolbar-end">{end}</div>}
      </div>
      <ActiveFilters groups={groups} selection={selection} onChange={apply} />
    </div>
  );
}
