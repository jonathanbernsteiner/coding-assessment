/** Which filter values are ticked, per group: { status: ["invited"], role: [] }. Pure, never mutated. */
export type FilterSelection = Readonly<Record<string, readonly string[]>>;

/** Ticks a value that is not ticked, unticks one that is. */
export function toggleFilter(selection: FilterSelection, groupId: string, value: string): FilterSelection {
  const current = selection[groupId] ?? [];
  const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
  return { ...selection, [groupId]: next };
}

/** How many values are ticked across all groups; the Filter button shows it. */
export function activeFilterCount(selection: FilterSelection): number {
  return Object.values(selection).reduce((total, values) => total + values.length, 0);
}
