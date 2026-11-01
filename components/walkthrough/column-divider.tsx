"use client";

import { COLUMN_MIN_PX } from "../../lib/walkthrough/client/record-layout.ts";
import { RECORD_TEXT } from "./texts.ts";
import type { ColumnWidth } from "./use-column-width.ts";

/** The questions column's id, for the divider's aria-controls. */
export const QUESTIONS_PANEL_ID = "record-questions";

/**
 * The line between the IDE and the questions column: drag it, or focus it and use the arrow keys
 * (Shift for bigger steps, Home and End for the limits); a double click puts it back.
 */
export function ColumnDivider({ column }: { readonly column: ColumnWidth }) {
  return (
    <div
      className="record-divider"
      role="separator"
      aria-orientation="vertical"
      aria-label={RECORD_TEXT.divider}
      aria-controls={QUESTIONS_PANEL_ID}
      aria-valuemin={COLUMN_MIN_PX}
      aria-valuemax={column.valueMax}
      aria-valuenow={column.valueNow}
      title={RECORD_TEXT.dividerHint}
      tabIndex={0}
      onPointerDown={column.onPointerDown}
      onKeyDown={column.onKeyDown}
      onDoubleClick={column.reset}
    />
  );
}
