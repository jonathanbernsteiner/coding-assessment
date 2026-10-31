"use client";

import { type RefObject, useEffect } from "react";
import { bindCamera } from "../../lib/review/camera-sync.ts";

interface SyncedCameraProps {
  readonly screen: RefObject<HTMLVideoElement | null>;
  readonly camera: RefObject<HTMLVideoElement | null>;
  /** The playing clip's sources: both <video>s are keyed by them, so a new clip means new elements. */
  readonly screenSrc: string | null;
  readonly cameraSrc: string | null;
}

/**
 * Keeps the silent camera clip in step with the screen clip (lib/review/camera-sync.ts), tied
 * again for every clip. Tied once, it stayed on the first clip's elements, and every later
 * answer's camera sat on its first frame.
 */
export function useSyncedCamera({ screen, camera, screenSrc, cameraSrc }: SyncedCameraProps): void {
  useEffect(() => {
    const screenElement = screen.current;
    const cameraElement = camera.current;
    if (screenElement === null || cameraElement === null) return;
    return bindCamera(screenElement, cameraElement);
  }, [screen, camera, screenSrc, cameraSrc]);
}
