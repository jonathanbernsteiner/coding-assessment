"use client";

import { type RefObject, useEffect } from "react";

/** Further apart than this, the camera jumps to the screen's time instead of drifting along. */
const MAX_DRIFT_SECONDS = 0.25;

function follow(camera: HTMLVideoElement, screen: HTMLVideoElement): void {
  if (Math.abs(camera.currentTime - screen.currentTime) > MAX_DRIFT_SECONDS) camera.currentTime = screen.currentTime;
}

function play(camera: HTMLVideoElement, screen: HTMLVideoElement): void {
  follow(camera, screen);
  // A camera that cannot play (still loading, autoplay rules) must never stop the screen.
  void camera.play().catch(() => undefined);
}

/**
 * Keeps the silent camera clip in step with the screen clip, which carries the controls and the
 * sound: play, pause, buffering, seeking, speed, and a drift check on every time update.
 */
export function useSyncedCamera(screenRef: RefObject<HTMLVideoElement | null>, cameraRef: RefObject<HTMLVideoElement | null>): void {
  useEffect(() => {
    const screen = screenRef.current;
    const camera = cameraRef.current;
    if (screen === null || camera === null) return;
    const handlers: readonly [keyof HTMLMediaElementEventMap, () => void][] = [
      ["playing", () => play(camera, screen)],
      ["pause", () => camera.pause()],
      ["waiting", () => camera.pause()],
      ["ended", () => camera.pause()],
      ["seeked", () => follow(camera, screen)],
      ["ratechange", () => {
        camera.playbackRate = screen.playbackRate;
      }],
      ["timeupdate", () => follow(camera, screen)],
    ];
    handlers.forEach(([event, handler]) => screen.addEventListener(event, handler));
    return () => handlers.forEach(([event, handler]) => screen.removeEventListener(event, handler));
  }, [screenRef, cameraRef]);
}
