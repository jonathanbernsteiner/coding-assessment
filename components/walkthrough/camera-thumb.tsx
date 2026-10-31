"use client";

import type { CSSProperties, ReactNode } from "react";
import { THUMB_DOCK_BOTTOM_PX, THUMB_DOCK_RIGHT_PX, thumbSize } from "../../lib/walkthrough/client/record-layout.ts";
import { RECORD_TEXT } from "./texts.ts";
import type { CameraThumb as CameraThumbState } from "./use-camera-thumb.ts";

function placementStyle({ placement }: CameraThumbState): CSSProperties {
  const { width, height } = thumbSize(placement.width);
  if (placement.position === null) return { width, height, right: THUMB_DOCK_RIGHT_PX, bottom: THUMB_DOCK_BOTTOM_PX };
  return { width, height, left: placement.position.x, top: placement.position.y };
}

interface CameraThumbProps {
  readonly thumb: CameraThumbState;
  /** The camera preview (or its error with Try again). */
  readonly children: ReactNode;
}

/**
 * The camera as a small thumbnail over the page: docked at the bottom right of the questions column,
 * dragged anywhere inside the window, resized from its top left corner, put back (docked, default
 * size) with a double click or Home. The arrows move it and + and - resize it from the keyboard.
 */
export function CameraThumb({ thumb, children }: CameraThumbProps) {
  return (
    <div
      ref={thumb.ref}
      className="camera-thumb"
      data-docked={thumb.placement.position === null ? "" : undefined}
      style={placementStyle(thumb)}
      role="group"
      aria-label={RECORD_TEXT.camera}
      title={RECORD_TEXT.cameraHint}
      tabIndex={0}
      onPointerDown={thumb.onPointerDown}
      onKeyDown={thumb.onKeyDown}
      onDoubleClick={thumb.dock}
    >
      {children}
      <span className="camera-thumb-resize" aria-hidden="true" onPointerDown={thumb.onResizePointerDown} />
    </div>
  );
}
