"use client";

import { type KeyboardEvent, type PointerEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import {
  DOCKED_THUMB,
  dockedPosition,
  fitThumb,
  movedThumb,
  type Point,
  resizedThumb,
  type Size,
  type ThumbPlacement,
  thumbAfterKey,
  thumbSize,
} from "../../lib/walkthrough/client/record-layout.ts";
import { followPointer } from "./pointer-drag.ts";

export interface CameraThumb {
  readonly placement: ThumbPlacement;
  readonly isDragging: boolean;
  readonly ref: RefObject<HTMLDivElement | null>;
  readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  readonly onResizePointerDown: (event: PointerEvent<HTMLElement>) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** Puts it back: docked at the bottom right of the questions column, at the default size. */
  readonly dock: () => void;
}

const viewport = (): Size => ({ width: window.innerWidth, height: window.innerHeight });
const isOnButton = (event: PointerEvent<HTMLElement>) => event.target instanceof Element && event.target.closest("button") !== null;

/**
 * Where the camera thumbnail is and how big: docked in the questions column until the candidate drags
 * it, then wherever it was dropped, always inside the window. It stays put while the questions go on
 * (the record page keeps it mounted). It is only the preview: the recording reads the stream itself.
 */
export function useCameraThumb(): CameraThumb {
  const ref = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<ThumbPlacement>(DOCKED_THUMB);
  const [isDragging, setDragging] = useState(false);

  useEffect(() => {
    const fit = () => setPlacement((current) => fitThumb(current, viewport()));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  /** Its top left corner on screen right now, docked or not. */
  const startPosition = useCallback((): Point => {
    const rect = ref.current?.getBoundingClientRect();
    return rect === undefined ? dockedPosition(thumbSize(placement.width), viewport()) : { x: rect.left, y: rect.top };
  }, [placement.width]);

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      // A press on its own button (the camera error's Try again) stays a click.
      if (event.button !== 0 || isOnButton(event)) return;
      event.preventDefault();
      const start = startPosition();
      const { width } = placement;
      setDragging(true);
      followPointer(event, (delta) => setPlacement(movedThumb(start, width, delta, viewport())), () => setDragging(false));
    },
    [placement, startPosition],
  );
  const onResizePointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const start = placement;
      const position = startPosition();
      setDragging(true);
      followPointer(event, (delta) => setPlacement(resizedThumb(start, position, delta.x, viewport())), () => setDragging(false));
    },
    [placement, startPosition],
  );
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const next = thumbAfterKey(event.key, event.shiftKey, placement, viewport());
      if (next === null) return;
      event.preventDefault();
      setPlacement(next);
    },
    [placement],
  );
  const dock = useCallback(() => setPlacement(DOCKED_THUMB), []);

  return { placement, isDragging, ref, onPointerDown, onResizePointerDown, onKeyDown, dock };
}
