import { type BoardColumn, type CandidateCard, COLUMN_TITLES } from "./board.ts";
import { BOARD_STATUS_LABELS, type BoardStatus, columnOf } from "./status.ts";
import { VERDICT_FILTER_LABELS } from "./verdict-summary.ts";

/** The Verdict group's choice for cards without a verdict yet. */
export const NO_VERDICT = "none";
const NO_VERDICT_LABEL = "No verdict yet";

/** Group ids of the Filter popover. Statuses come in one group per column: "status:<column>". */
export const FILTER_GROUP_IDS = { challenge: "challenge", verdict: "verdict", statusPrefix: "status:", withdrawn: "withdrawn" } as const;
/** The Withdrawn group's one option: tick it to see the withdrawn candidates. */
export const WITHDRAWN_OPTION: FilterOption = { value: "withdrawn", label: "Withdrawn candidates" };

/** Which values are ticked per group id, as the shared FilterMenu keeps them. */
export type FilterSelection = Readonly<Record<string, readonly string[]>>;

export interface FilterOption {
  readonly value: string;
  readonly label: string;
}

export interface FilterGroup {
  readonly id: string;
  /** "Challenge", "Not Started", "Completed", "Verdict": the small heading over the tick boxes. */
  readonly label: string;
  readonly options: readonly FilterOption[];
}

export interface BoardFilter {
  /** Matches anywhere in the name or the email, ignoring case. */
  readonly search: string;
  readonly challengeIds: readonly string[];
  readonly statuses: readonly string[];
  /** Verdict summary keys, or NO_VERDICT. */
  readonly verdicts: readonly string[];
  readonly showWithdrawn: boolean;
}

export const NO_FILTER: BoardFilter = { search: "", challengeIds: [], statuses: [], verdicts: [], showWithdrawn: false };

/** The search box and the popover's ticks as one filter. */
export function boardFilterOf(search: string, selection: FilterSelection): BoardFilter {
  const statusGroups = Object.entries(selection).filter(([id]) => id.startsWith(FILTER_GROUP_IDS.statusPrefix));
  return {
    search,
    challengeIds: selection[FILTER_GROUP_IDS.challenge] ?? [],
    statuses: statusGroups.flatMap(([, ticked]) => ticked),
    verdicts: selection[FILTER_GROUP_IDS.verdict] ?? [],
    showWithdrawn: (selection[FILTER_GROUP_IDS.withdrawn] ?? []).includes(WITHDRAWN_OPTION.value),
  };
}

const matchesSearch = (card: CandidateCard, search: string) => {
  const needle = search.trim().toLowerCase();
  return needle === "" || card.name.toLowerCase().includes(needle) || card.email.toLowerCase().includes(needle);
};

const isTicked = (ticked: readonly string[], value: string) => ticked.length === 0 || ticked.includes(value);

export function cardMatches(card: CandidateCard, filter: BoardFilter): boolean {
  if (card.status.key === "withdrawn" && !filter.showWithdrawn) return false;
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

/** Every status present on the board, under its column's title, in column order. Withdrawn has its own group. */
function statusGroups(columns: readonly BoardColumn[]): readonly FilterGroup[] {
  const present = new Set(columns.flatMap((column) => column.cards.map((card) => card.status.key)));
  const statuses = (Object.keys(BOARD_STATUS_LABELS) as BoardStatus[]).filter((status) => present.has(status) && status !== "withdrawn");
  return columns.flatMap((column): readonly FilterGroup[] => {
    const own = statuses.filter((status) => columnOf(status) === column.stage);
    if (own.length === 0) return [];
    return [{ id: `${FILTER_GROUP_IDS.statusPrefix}${column.stage}`, label: COLUMN_TITLES[column.stage], options: own.map((value) => ({ value, label: BOARD_STATUS_LABELS[value] })) }];
  });
}

/** The popover's groups: the role's challenges, the statuses on the board by column, and every verdict summary. */
export function filterGroupsOf(columns: readonly BoardColumn[], challenges: readonly FilterOption[]): readonly FilterGroup[] {
  const verdicts = [...Object.entries(VERDICT_FILTER_LABELS).map(([value, label]) => ({ value, label })), { value: NO_VERDICT, label: NO_VERDICT_LABEL }];
  return [
    { id: FILTER_GROUP_IDS.challenge, label: "Challenge", options: challenges },
    ...statusGroups(columns),
    { id: FILTER_GROUP_IDS.verdict, label: "Verdict", options: verdicts },
    { id: FILTER_GROUP_IDS.withdrawn, label: "Withdrawn", options: [WITHDRAWN_OPTION] },
  ];
}
