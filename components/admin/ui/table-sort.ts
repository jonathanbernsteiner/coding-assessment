/** Sorting a table's rows by one column. Pure: returns new arrays, never sorts in place. */
export type SortDirection = "ascending" | "descending";
export type SortValue = string | number | null;

export interface SortState {
  readonly columnId: string;
  readonly direction: SortDirection;
}

export interface SortableRow {
  readonly sortValues?: Readonly<Record<string, SortValue>>;
}

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Empty values always sort last, whichever the direction. */
function compareValues(left: SortValue, right: SortValue, direction: SortDirection): number {
  if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
  const order = typeof left === "number" && typeof right === "number" ? left - right : collator.compare(String(left), String(right));
  return direction === "ascending" ? order : -order;
}

export function sortRows<Row extends SortableRow>(rows: readonly Row[], sort: SortState | null): readonly Row[] {
  if (sort === null) return rows;
  const valueOf = (row: Row) => row.sortValues?.[sort.columnId] ?? null;
  return rows.toSorted((left, right) => compareValues(valueOf(left), valueOf(right), sort.direction));
}

/** A click on a header: a new column sorts ascending, the same column flips. */
export function nextSort(current: SortState | null, columnId: string): SortState {
  if (current?.columnId !== columnId) return { columnId, direction: "ascending" };
  return { columnId, direction: current.direction === "ascending" ? "descending" : "ascending" };
}
