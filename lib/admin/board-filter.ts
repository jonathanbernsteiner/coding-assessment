/**
 * The role board's search and Filter, applied to the cards. Tick any
 * number of challenges and statuses; within a group any ticked one matches, across groups all must.
 * Nothing ticked in a group lets every card through, the withdrawn excepted: they show only while
 * Withdrawn is ticked (status-filter.ts). Pure.
 */
import type { BoardColumn, CandidateCard } from "./board.ts";
import { type FilterableStatus, matchesStatusFilter, presentStatusOptions } from "./status-filter.ts";
import { isTicked, matchesNameOrEmail } from "./list-match.ts";

/** Group ids of the Filter popover. */
const FILTER_GROUP_IDS = { challenge: "challenge", status: "status" } as const;

/** Which values are ticked per group id, as the shared FilterMenu keeps them. */
export type FilterSelection = Readonly<Record<string, readonly string[]>>;

export interface FilterOption {
  readonly value: string;
  readonly label: string;
}

export interface FilterGroup {
  readonly id: string;
  /** "Assessment", "Status": the small heading over the tick boxes. */
  readonly label: string;
  readonly options: readonly FilterOption[];
}

export interface BoardFilter {
  /** Matches anywhere in the name or the email, ignoring case. */
  readonly search: string;
  readonly challengeIds: readonly string[];
  /** status-filter.ts values: what the chips say, and "withdrawn". */
  readonly statuses: readonly string[];
}

/** The search box and the popover's ticks as one filter. */
export function boardFilterOf(search: string, selection: FilterSelection): BoardFilter {
  return { search, challengeIds: selection[FILTER_GROUP_IDS.challenge] ?? [], statuses: selection[FILTER_GROUP_IDS.status] ?? [] };
}


export function cardMatches(card: CandidateCard, filter: BoardFilter): boolean {
  return matchesNameOrEmail(card, filter.search) && isTicked(filter.challengeIds, card.challengeId) && matchesStatusFilter(card.status, filter.statuses);
}

/** The same columns with only the matching cards; the column counts follow. */
export function filterColumns(columns: readonly BoardColumn[], filter: BoardFilter): readonly BoardColumn[] {
  return columns.map((column) => ({ ...column, cards: column.cards.filter((card) => cardMatches(card, filter)) }));
}

/** The popover's groups: the role's assessments (challenges), then the statuses that occur on the board as the chips say them, Withdrawn last. */
export function filterGroupsOf(challenges: readonly FilterOption[], statuses: readonly FilterableStatus[]): readonly FilterGroup[] {
  return [
    { id: FILTER_GROUP_IDS.challenge, label: "Assessment", options: challenges },
    { id: FILTER_GROUP_IDS.status, label: "Status", options: presentStatusOptions(statuses) },
  ];
}
