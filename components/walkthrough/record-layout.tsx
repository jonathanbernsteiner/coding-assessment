"use client";

import type { CSSProperties, ReactNode } from "react";
import { dockReservePx, thumbSize } from "../../lib/walkthrough/client/record-layout.ts";
import { CameraThumb } from "./camera-thumb.tsx";
import { ColumnDivider } from "./column-divider.tsx";
import { RecordBar } from "./record-bar.tsx";
import { useCameraThumb } from "./use-camera-thumb.ts";
import { useColumnWidth } from "./use-column-width.ts";

/** The CSS variables the record page's grid and the questions column's footer read (app/walkthrough.css). */
const COLUMN_VAR = "--questions-width";
const DOCK_VAR = "--camera-dock";

interface RecordLayoutProps {
  readonly title: string;
  /** The top bar's right end: microphone control and recording clock. */
  readonly barEnd: ReactNode;
  /** The submitted code: the browser IDE, or the read-only view. */
  readonly code: ReactNode;
  /** The questions column (an aside with QUESTIONS_PANEL_ID). */
  readonly panel: ReactNode;
  /** The camera preview, shown as the thumbnail. */
  readonly camera: ReactNode;
  /** The share modal, over everything. */
  readonly overlay: ReactNode;
}

/**
 * The record page's frame: the full window
 * with no page scroll, a slim top bar, the IDE filling the left, a divider the candidate can drag, the
 * questions column at the right with the camera thumbnail docked at its bottom right over the buttons.
 * While docked, the column keeps the thumbnail's room free above its buttons.
 */
export function RecordLayout({ title, barEnd, code, panel, camera, overlay }: RecordLayoutProps) {
  const column = useColumnWidth();
  const thumb = useCameraThumb();
  const reserve = thumb.placement.position === null ? dockReservePx(thumbSize(thumb.placement.width)) : 0;
  const style = { [DOCK_VAR]: `${reserve}px`, ...(column.width === null ? {} : { [COLUMN_VAR]: `${column.width}px` }) } as CSSProperties;
  return (
    <div className="record-room" style={style} data-dragging={column.isDragging || thumb.isDragging ? "" : undefined}>
      <RecordBar title={title}>{barEnd}</RecordBar>
      <div className="record-body">
        {code}
        <ColumnDivider column={column} />
        {panel}
      </div>
      <CameraThumb thumb={thumb}>{camera}</CameraThumb>
      {overlay}
    </div>
  );
}
