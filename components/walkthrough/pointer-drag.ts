import type { PointerEvent } from "react";
import type { Point } from "../../lib/walkthrough/client/record-layout.ts";

/** A press that moves less than this is a click, not a drag. */
const DRAG_THRESHOLD_PX = 3;

/**
 * Follows one pointer from its press until it is released. The pointer is captured, so the IDE's
 * iframe under it never swallows the moves. `onMove` gets the distance from the press.
 */
export function followPointer(event: PointerEvent<HTMLElement>, onMove: (delta: Point) => void, onEnd: () => void): void {
  const target = event.currentTarget;
  const { pointerId } = event;
  const origin = { x: event.clientX, y: event.clientY };
  let hasMoved = false;
  target.setPointerCapture(pointerId);
  const move = (next: globalThis.PointerEvent) => {
    const delta = { x: next.clientX - origin.x, y: next.clientY - origin.y };
    if (!hasMoved && Math.hypot(delta.x, delta.y) <= DRAG_THRESHOLD_PX) return;
    hasMoved = true;
    onMove(delta);
  };
  const end = () => {
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", end);
    target.removeEventListener("pointercancel", end);
    if (target.hasPointerCapture(pointerId)) target.releasePointerCapture(pointerId);
    onEnd();
  };
  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", end);
  target.addEventListener("pointercancel", end);
}
