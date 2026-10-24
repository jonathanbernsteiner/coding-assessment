"use client";

import { type ReactNode, useState } from "react";
import { SortDownIcon, SortIcon, SortUpIcon } from "./icons.tsx";
import { nextSort, type SortState, type SortValue, sortRows } from "./table-sort.ts";

export interface TableColumn {
  readonly id: string;
  readonly header: string;
  readonly isSortable?: boolean;
  readonly align?: "start" | "end";
}

export interface TableRow {
  readonly id: string;
  /** What each column shows, by column id. Plain elements, so a server page can pass them. */
  readonly cells: Readonly<Record<string, ReactNode>>;
  /** What each sortable column sorts by, by column id. */
  readonly sortValues?: Readonly<Record<string, SortValue>>;
}

interface TableProps {
  /** Names the table for screen readers, e.g. "Submissions". */
  readonly label: string;
  readonly columns: readonly TableColumn[];
  readonly rows: readonly TableRow[];
  readonly initialSort?: SortState;
  /** Shown instead of the table when there are no rows (an EmptyState). */
  readonly empty?: ReactNode;
}

const endClass = (column: TableColumn) => (column.align === "end" ? "ui-cell--end" : undefined);

function SortMark({ state }: { readonly state: SortState["direction"] | null }) {
  if (state === "ascending") return <SortUpIcon />;
  if (state === "descending") return <SortDownIcon />;
  return <SortIcon />;
}

interface HeaderCellProps {
  readonly column: TableColumn;
  readonly sort: SortState | null;
  readonly onSort: (columnId: string) => void;
}

function HeaderCell({ column, sort, onSort }: HeaderCellProps) {
  const direction = sort?.columnId === column.id ? sort.direction : null;
  const className = endClass(column);
  if (column.isSortable !== true) return <th scope="col" className={className}>{column.header}</th>;
  return (
    <th scope="col" className={className} aria-sort={direction ?? "none"}>
      <button type="button" className="ui-sort" onClick={() => onSort(column.id)}>
        {column.header}
        <SortMark state={direction} />
      </button>
    </th>
  );
}

/** A table in a card: sortable headers, rows from the page, and an empty state when there is nothing. */
export function Table({ label, columns, rows, initialSort, empty }: TableProps) {
  const [sort, setSort] = useState<SortState | null>(initialSort ?? null);
  if (rows.length === 0 && empty !== undefined) return <div className="ui-card">{empty}</div>;
  return (
    <div className="ui-card ui-card--flush ui-table-wrap">
      <table className="ui-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => (
              <HeaderCell key={column.id} column={column} sort={sort} onSort={(columnId) => setSort(nextSort(sort, columnId))} />
            ))}
          </tr>
        </thead>
        <tbody>
          {sortRows(rows, sort).map((row) => (
            <tr key={row.id}>
              {columns.map((column) => (
                <td key={column.id} className={endClass(column)}>{row.cells[column.id] ?? null}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
