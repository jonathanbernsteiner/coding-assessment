/** The Filter popover's fields and what is chosen in them, as plain data: shared by the popover and the active filter chips. Pure. */
import type { ReactNode } from "react";
import { type FilterSelection, toggleFilter } from "../admin/ui/filter-state.ts";

export interface FilterOption {
  readonly value: string;
  readonly label: string;
}

/** One field of the popover. */
export interface FilterGroup {
  readonly id: string;
  readonly label: string;
  /** The 16 px glyph before the field's name, in the popover and on its chip. */
  readonly icon: ReactNode;
  readonly options: readonly FilterOption[];
  /**
   * One choice at a time (the date range, Needs a nudge); `defaultValue` stands for nothing chosen. When the default
   * is one of the options ("Any time") they are round marks; else tick boxes, and unticking the one ticked clears it.
   */
  readonly single?: { readonly defaultValue: string };
}

/** Round marks where the field offers its default as a choice ("Any time"); tick boxes otherwise. */
export const isRadioGroup = (group: FilterGroup): boolean => group.single !== undefined && group.options.some((option) => option.value === group.single?.defaultValue);

export const isChosen = (group: FilterGroup, selection: FilterSelection, value: string): boolean => {
  const ticked = selection[group.id] ?? [];
  return group.single === undefined ? ticked.includes(value) : (ticked[0] ?? group.single.defaultValue) === value;
};

/** Ticks or unticks a value; in a single choice field the value replaces the choice, and the default or the one already chosen clears it. */
export function chooseValue(group: FilterGroup, selection: FilterSelection, value: string): FilterSelection {
  if (group.single === undefined) return toggleFilter(selection, group.id, value);
  const isClearing = value === group.single.defaultValue || (selection[group.id] ?? []).includes(value);
  return { ...selection, [group.id]: isClearing ? [] : [value] };
}

/** The labels of what is chosen in a field, in the field's order; none for the default of a single choice field. */
export const chosenLabelsOf = (group: FilterGroup, selection: FilterSelection): readonly string[] =>
  group.options.filter((option) => (selection[group.id] ?? []).includes(option.value)).map((option) => option.label);

/** The fields as the search narrows them: a field whose name holds it keeps every value, any other only the values that do; empty fields drop. */
export function searchGroups(groups: readonly FilterGroup[], needle: string): readonly FilterGroup[] {
  const search = needle.trim().toLowerCase();
  if (search === "") return groups;
  return groups
    .map((group) => (group.label.toLowerCase().includes(search) ? group : { ...group, options: group.options.filter((option) => option.label.toLowerCase().includes(search)) }))
    .filter((group) => group.options.length > 0);
}

/** Every field emptied: what Clear all leaves. */
export const clearedSelection = (groups: readonly FilterGroup[]): FilterSelection => Object.fromEntries(groups.map((group) => [group.id, [] as readonly string[]]));
