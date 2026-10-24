import { COLUMN_TITLES, type BoardColumn, type CandidateCard } from "./board.ts";
import { BOARD_STATUS_LABELS, type BoardStatus, columnOf } from "./status.ts";
import { VERDICT_FILTER_LABELS } from "./verdict-summary.ts";

/** The Verdict group's choice for cards without a verdict yet. */
export const NO_VERDICT = "none";
const NO_VERDICT_LABEL = "No verdict yet";

export interface BoardFilter {
  /** Matches anywhere in the name or the email, ignoring case. */
  readonly search: string;
  readonly challengeIds: readonly string[];
  readonly statuses: readonly BoardStatus[];
  /** Verdict summary keys, or NO_VERDICT. */
  readonly verdicts: readonly string[];
}

export const NO_FILTER: BoardFilter = { search: "", challengeIds: [], statuses: [], verdicts: [] };

export interface FilterOption {
  readonly value: string;
  readonly label: string;
}

export interface FilterGroup {
  readonly key: "challengeIds" | "statuses" | "verdicts";
  /** "Challenge", "Not Started", "Completed", "Verdict": the small heading over the tick boxes. */
  readonly title: string;
  readonly options: readonly FilterOption[];
}

const matchesSearch = (card: CandidateCard, search: string) => {
  const needle = search.trim().toLowerCase();
  return needle === "" || card.name.toLowerCase().includes(needle) || card.email.toLowerCase().includes(needle);
};

const isTicked = <T extends string>(ticked: readonly T[], value: T) => ticked.length === 0 || ticked.includes(value);

export function cardMatches(card: CandidateCard, filter: BoardFilter): boolean {
  return (
    matchesSearch(card, filter.search) &&
    isTicked(filter.challengeIds, card.challengeId) &&
    isTicked(filter.statuses, card.status.key) &&
    isTicked(filter.verdicts, card.verdict?.key ?? NO_VERDICT)
  );
}

/** The same columns with only the matching cards; the column counts follow. */
export function filterColumns(columns: readonly BoardColumn[], filter: BoardFilter): readonly BoardColumn[] {
  return columns.map((column) => ({ ...column, cards: column.cards.filter((card) => cardMatches(card, filter)) }));
}

/** How many tick boxes are ticked (the search box is not counted). */
export const activeFilterCount = (filter: BoardFilter) => filter.challengeIds.length + filter.statuses.length + filter.verdicts.length;

const flip = <T extends string>(list: readonly T[], item: T): readonly T[] => (list.includes(item) ? list.filter((other) => other !== item) : [...list, item]);
const isBoardStatus = (value: string): value is BoardStatus => Object.hasOwn(BOARD_STATUS_LABELS, value);

/** Ticks or unticks one choice, returning a new filter. An unknown status is ignored. */
export function toggled(filter: BoardFilter, key: FilterGroup["key"], value: string): BoardFilter {
  if (key === "challengeIds") return { ...filter, challengeIds: flip(filter.challengeIds, value) };
  if (key === "verdicts") return { ...filter, verdicts: flip(filter.verdicts, value) };
  return isBoardStatus(value) ? { ...filter, statuses: flip(filter.statuses, value) } : filter;
}

/** Every status present on the board, under its column's title, in column order. */
function statusGroups(columns: readonly BoardColumn[]): readonly FilterGroup[] {
  const present = new Set(columns.flatMap((column) => column.cards.map((card) => card.status.key)));
  const statuses = (Object.keys(BOARD_STATUS_LABELS) as BoardStatus[]).filter((status) => present.has(status));
  return columns.flatMap((column): readonly FilterGroup[] => {
    const own = statuses.filter((status) => columnOf(status) === column.stage);
    return own.length === 0 ? [] : [{ key: "statuses", title: COLUMN_TITLES[column.stage], options: own.map((value) => ({ value, label: BOARD_STATUS_LABELS[value] })) }];
  });
}

/** The popover's groups: the role's challenges, the statuses on the board by column, and every verdict summary. */
export function filterGroupsOf(columns: readonly BoardColumn[], challenges: readonly FilterOption[]): readonly FilterGroup[] {
  const verdicts = [...Object.entries(VERDICT_FILTER_LABELS).map(([value, label]) => ({ value, label })), { value: NO_VERDICT, label: NO_VERDICT_LABEL }];
  return [{ key: "challengeIds", title: "Challenge", options: challenges }, ...statusGroups(columns), { key: "verdicts", title: "Verdict", options: verdicts }];
}
