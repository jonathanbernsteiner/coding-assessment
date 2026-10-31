/** The review player's camera picture: plays with the screen, follows its speed, seeks only on drift. */
import { describe, expect, it } from "vitest";
import { bindCamera, cameraSeekTarget, MAX_DRIFT_SECONDS, type SyncedMedia } from "../lib/review/camera-sync.ts";

/** A <video> as far as the sync needs it: its clock, its speed, play and pause, and its events. */
class FakeMedia extends EventTarget implements SyncedMedia {
  playbackRate = 1;
  paused = true;
  /** Every time the sync set the clock. */
  seeks: readonly number[] = [];
  playCalls = 0;
  readonly duration = 10;
  private time = 0;

  get currentTime(): number {
    return this.time;
  }

  set currentTime(value: number) {
    this.time = value;
    this.seeks = [...this.seeks, value];
  }

  /** Moves the clock as playback does, without counting a seek. */
  advanceTo(seconds: number): void {
    this.time = seconds;
  }

  play(): Promise<void> {
    this.playCalls += 1;
    this.paused = false;
    return Promise.resolve();
  }

  pause(): void {
    this.paused = true;
  }

  emit(type: string): void {
    this.dispatchEvent(new Event(type));
  }
}

describe("cameraSeekTarget", () => {
  it("leaves a camera within the drift alone", () => {
    expect(cameraSeekTarget(4.0, 4.0 + MAX_DRIFT_SECONDS, 10)).toBeNull();
    expect(cameraSeekTarget(4.2, 4.0, 10)).toBeNull();
  });

  it("jumps a camera further off to the screen's time", () => {
    expect(cameraSeekTarget(0, 3.5, 10)).toBe(3.5);
    expect(cameraSeekTarget(6, 3.5, 10)).toBe(3.5);
  });

  it("rests a shorter camera clip on its last frame instead of seeking past its end", () => {
    expect(cameraSeekTarget(2, 9.9, 9.5)).toBe(9.5);
    expect(cameraSeekTarget(9.5, 9.9, 9.5)).toBeNull();
  });

  it("seeks a camera without a known length (a recorder's WebM) like any other", () => {
    expect(cameraSeekTarget(0, 3.5, Number.POSITIVE_INFINITY)).toBe(3.5);
    expect(cameraSeekTarget(0, 3.5, Number.NaN)).toBe(3.5);
  });
});

describe("bindCamera", () => {
  it("plays and pauses the camera with the screen", () => {
    const screen = new FakeMedia();
    const camera = new FakeMedia();
    bindCamera(screen, camera);
    screen.emit("playing");
    expect(camera.paused).toBe(false);
    for (const type of ["pause", "waiting", "ended"]) {
      camera.paused = false;
      screen.emit(type);
      expect(camera.paused, type).toBe(true);
    }
  });

  it("starts the camera at once when the screen is already playing (a new clip while playing)", () => {
    const screen = new FakeMedia();
    screen.paused = false;
    screen.advanceTo(2);
    const camera = new FakeMedia();
    bindCamera(screen, camera);
    expect(camera.playCalls).toBe(1);
    expect(camera.currentTime).toBe(2);
  });

  it("never seeks a camera playing in step, only one that drifted", () => {
    const screen = new FakeMedia();
    const camera = new FakeMedia();
    bindCamera(screen, camera);
    screen.emit("playing");
    [0.25, 0.5, 0.75, 1].forEach((seconds) => {
      screen.advanceTo(seconds);
      camera.advanceTo(seconds - 0.1);
      screen.emit("timeupdate");
    });
    expect(camera.seeks).toEqual([]);
    screen.advanceTo(5);
    screen.emit("seeked");
    expect(camera.seeks).toEqual([5]);
  });

  it("takes the screen's speed when tied and when it changes", () => {
    const screen = new FakeMedia();
    screen.playbackRate = 1.5;
    const camera = new FakeMedia();
    bindCamera(screen, camera);
    expect(camera.playbackRate).toBe(1.5);
    screen.playbackRate = 2;
    screen.emit("ratechange");
    expect(camera.playbackRate).toBe(2);
  });

  it("lets go of the screen when undone, so a replaced camera is no longer driven", () => {
    const screen = new FakeMedia();
    const first = new FakeMedia();
    bindCamera(screen, first)();
    const second = new FakeMedia();
    bindCamera(screen, second);
    screen.emit("playing");
    expect(first.playCalls).toBe(0);
    expect(second.playCalls).toBe(1);
  });

  it("never lets a camera that refuses to play throw", async () => {
    const screen = new FakeMedia();
    const camera = new FakeMedia();
    camera.play = () => Promise.reject(new Error("NotAllowedError"));
    bindCamera(screen, camera);
    expect(() => screen.emit("playing")).not.toThrow();
    await Promise.resolve();
  });
});
