"use client";

import { type ReactNode, useState } from "react";
import { SortDownIcon, SortIcon, SortUpIcon } from "./icons.tsx";
import { nextSort, type SortState, type SortValue, sortRows } from "./table-sort.ts";
import { TableWrap } from "./table-wrap.tsx";

export { TableFooter, type TableFooterProps } from "./table-footer.tsx";

export interface TableColumn {
  readonly id: string;
  readonly header: string;
  readonly isSortable?: boolean;
  readonly align?: "start" | "end";
  /** "mono": numbers and ids in Geist Mono. */
  readonly font?: "sans" | "mono";
}

export interface TableRow {
  readonly id: string;
  /** What each column shows, by column id. Plain elements, so a server page can pass them. */
  readonly cells: Readonly<Record<string, ReactNode>>;
  /** What each sortable column sorts by, by column id. */
  readonly sortValues?: Readonly<Record<string, SortValue>>;
  /** Makes the whole row open a page (the first cell's link, on a click anywhere in the row). */
  readonly href?: string;
}

interface TableProps {
  /** Names the table for screen readers, e.g. "Submissions". */
  readonly label: string;
  readonly columns: readonly TableColumn[];
  readonly rows: readonly TableRow[];
  readonly initialSort?: SortState;
  /** Shown instead of the table when there are no rows (an EmptyState). */
  readonly empty?: ReactNode;
  /** The 48 px bar under the rows: a `TableFooter` with "Showing a–b of n" and the pages. */
  readonly footer?: ReactNode;
}

const cellClass = (column: TableColumn) => [column.align === "end" && "ui-cell--end", column.font === "mono" && "ui-cell--mono"].filter(Boolean).join(" ") || undefined;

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
  const className = cellClass(column);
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

/** An edge-to-edge table: an uppercase header on the subtle fill, 37 px rows, sortable columns, a footer with the pages. */
export function Table({ label, columns, rows, initialSort, empty, footer }: TableProps) {
  const [sort, setSort] = useState<SortState | null>(initialSort ?? null);
  if (rows.length === 0 && empty !== undefined) return <>{empty}</>;
  return (
    <TableWrap footer={footer}>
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
            <tr key={row.id} className={row.href === undefined ? undefined : "ui-row--link"} data-href={row.href}>
              {columns.map((column) => (
                <td key={column.id} className={cellClass(column)}>{row.cells[column.id] ?? null}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}
