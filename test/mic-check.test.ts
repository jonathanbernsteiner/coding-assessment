/**
 * The record page's microphone check.
 * No take starts without a live microphone that was heard or confirmed; while recording, an ended
 * or long silent microphone is said at once.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MicPanel } from "../components/walkthrough/device-panels.tsx";
import { MicCheckAlert } from "../components/walkthrough/mic-check-alert.tsx";
import { openCameraWithMic } from "../lib/media/devices.ts";
import { isSound, meterLevel } from "../lib/media/level.ts";
import { canConfirm, LONG_SILENCE_MS, type MicFacts, micHealth, type TrackReading } from "../lib/media/mic-health.ts";
import { MEDIA_MESSAGES, MIC_CHECK_TEXT, micErrorMessage } from "../lib/media/messages.ts";

afterEach(() => vi.unstubAllGlobals());

const live: TrackReading = { readyState: "live", enabled: true };
const ended: TrackReading = { readyState: "ended", enabled: true };
const OPENED_AT = 1_000;

/** A live, running microphone that opened at 1 s, nothing heard yet, no take wanted. */
function facts(overrides: Partial<MicFacts> = {}): MicFacts {
  return {
    mic: live,
    recorded: live,
    isAudioRunning: true,
    openedAtMs: OPENED_AT,
    heardAtMs: null,
    confirmedAtMs: null,
    isStartWanted: false,
    isRecording: false,
    answeringSinceMs: null,
    nowMs: 5_000,
    ...overrides,
  };
}

describe("before a take starts", () => {
  it("is ready once the microphone was heard since it opened", () => {
    expect(micHealth(facts({ heardAtMs: 4_000, isStartWanted: true }))).toEqual({ isReady: true, alert: null });
  });

  it("holds the take back while nothing was heard, and says so once the take is wanted", () => {
    expect(micHealth(facts())).toEqual({ isReady: false, alert: null });
    expect(micHealth(facts({ isStartWanted: true }))).toEqual({ isReady: false, alert: "not_heard" });
    expect(canConfirm("not_heard")).toBe(true);
  });

  it("does not count sound heard before the current microphone came in", () => {
    expect(micHealth(facts({ heardAtMs: OPENED_AT - 1, isStartWanted: true })).isReady).toBe(false);
  });

  it("lets the candidate say the microphone works, for this microphone only", () => {
    expect(micHealth(facts({ confirmedAtMs: 2_000, isStartWanted: true }))).toEqual({ isReady: true, alert: null });
    expect(micHealth(facts({ confirmedAtMs: OPENED_AT - 1, isStartWanted: true })).isReady).toBe(false);
  });

  it("says an ended microphone at once, even while exploring, heard or confirmed or not", () => {
    const health = micHealth(facts({ mic: ended, heardAtMs: 4_000, confirmedAtMs: 4_500 }));
    expect(health).toEqual({ isReady: false, alert: "ended" });
    expect(canConfirm(health.alert)).toBe(false);
  });

  it("says a microphone that never opened at once, and a recorded track that ended", () => {
    expect(micHealth(facts({ mic: null, recorded: live }))).toEqual({ isReady: false, alert: "no_microphone" });
    expect(micHealth(facts({ mic: null, recorded: null }))).toEqual({ isReady: false, alert: "no_microphone" });
    expect(micHealth(facts({ recorded: ended, heardAtMs: 4_000 }))).toEqual({ isReady: false, alert: "ended" });
    expect(micHealth(facts({ mic: { readyState: "live", enabled: false }, heardAtMs: 4_000 })).isReady).toBe(false);
  });

  it("holds the take back while Web Audio is suspended (it would record silence or nothing), said only once the take is wanted", () => {
    expect(micHealth(facts({ isAudioRunning: false, heardAtMs: 4_000 }))).toEqual({ isReady: false, alert: null });
    expect(micHealth(facts({ isAudioRunning: false, heardAtMs: 4_000, isStartWanted: true }))).toEqual({ isReady: false, alert: "suspended" });
  });
});

describe("while recording", () => {
  const recording = (overrides: Partial<MicFacts>) => facts({ isRecording: true, heardAtMs: 2_000, ...overrides });

  it("says at once when the microphone ends mid answer", () => {
    expect(micHealth(recording({ answeringSinceMs: 3_000 }))).toEqual({ isReady: true, alert: null });
    expect(micHealth(recording({ answeringSinceMs: 3_000, mic: ended }))).toEqual({ isReady: false, alert: "ended" });
  });

  it("says when an answer stays silent for long, counted from the answer's start, and stops once sound comes back", () => {
    const answerStart = 10_000;
    expect(micHealth(recording({ answeringSinceMs: answerStart, nowMs: answerStart + LONG_SILENCE_MS - 1 })).alert).toBeNull();
    expect(micHealth(recording({ answeringSinceMs: answerStart, nowMs: answerStart + LONG_SILENCE_MS })).alert).toBe("silent");
    expect(micHealth(recording({ answeringSinceMs: answerStart, heardAtMs: answerStart + LONG_SILENCE_MS, nowMs: answerStart + LONG_SILENCE_MS + 1 })).alert).toBeNull();
  });

  it("never says silence while a question is being read", () => {
    expect(micHealth(recording({ answeringSinceMs: null, nowMs: 10 * LONG_SILENCE_MS })).alert).toBeNull();
  });

  it("counts silence from a microphone switched in mid answer, not from the old one's last sound", () => {
    expect(micHealth(recording({ answeringSinceMs: 3_000, openedAtMs: 20_000, nowMs: 20_000 + LONG_SILENCE_MS - 1 })).alert).toBeNull();
  });
});

describe("the level the check listens to", () => {
  it("hears a voice, not a quiet room or digital silence", () => {
    expect(isSound(new Float32Array(1024).fill(0.05))).toBe(true);
    expect(isSound(new Float32Array(1024).fill(0.003))).toBe(false);
    expect(isSound(new Float32Array(1024))).toBe(false);
    expect(meterLevel(new Float32Array(1024).fill(0.05))).toBeCloseTo(0.3);
    expect(meterLevel(new Float32Array(1024).fill(1))).toBe(1);
  });
});

describe("opening camera and microphone", () => {
  it("keeps the camera on alone when only the microphone fails, and says why", async () => {
    const camera = { getAudioTracks: () => [] } as unknown as MediaStream;
    const refused = new DOMException("Could not start audio source", "NotReadableError");
    const getUserMedia = vi.fn(async (constraints: MediaStreamConstraints) => {
      if (constraints.audio !== false) throw refused;
      return camera;
    });
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    expect(await openCameraWithMic("gone")).toEqual({ stream: camera, micError: refused });
    expect(getUserMedia).toHaveBeenNthCalledWith(1, expect.objectContaining({ audio: { deviceId: { ideal: "gone" } } }));
    expect(getUserMedia).toHaveBeenNthCalledWith(2, expect.objectContaining({ audio: false }));
  });

  it("throws the pair's error when the camera alone fails too", async () => {
    const busy = new DOMException("Device in use", "NotReadableError");
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn(async () => Promise.reject(busy)) } });
    await expect(openCameraWithMic(null)).rejects.toBe(busy);
  });

  it("says a blocked microphone as blocked, anything else as not heard", () => {
    expect(micErrorMessage(new DOMException("denied", "NotAllowedError"))).toBe(MEDIA_MESSAGES.micBlocked);
    expect(micErrorMessage(new DOMException("busy", "NotReadableError"))).toBe(MEDIA_MESSAGES.micNotHeard);
    expect(MEDIA_MESSAGES.micNotHeard).toBe("We can't hear your microphone. Pick another one or check it isn't muted.");
  });
});

describe("the alert at the microphone control", () => {
  const noop = () => undefined;

  it("shows nothing while the microphone is fine", () => {
    expect(renderToStaticMarkup(createElement(MicCheckAlert, { message: null, canConfirm: false, confirm: noop, retry: noop }))).toBe("");
  });

  it("says it cannot hear the microphone with Try again, and My microphone works only when it may be confirmed", () => {
    const ended = renderToStaticMarkup(createElement(MicCheckAlert, { message: MEDIA_MESSAGES.micNotHeard, canConfirm: false, confirm: noop, retry: noop }));
    expect(ended).toContain('role="alert"');
    expect(ended).toContain("We can&#x27;t hear your microphone. Pick another one or check it isn&#x27;t muted.");
    expect(ended).toContain(`>${MIC_CHECK_TEXT.retry}</button>`);
    expect(ended).not.toContain(MIC_CHECK_TEXT.confirm);
    const unheard = renderToStaticMarkup(createElement(MicCheckAlert, { message: MEDIA_MESSAGES.micNotHeard, canConfirm: true, confirm: noop, retry: noop }));
    expect(unheard).toContain(`>${MIC_CHECK_TEXT.confirm}</button>`);
  });

  it("sits inside the microphone panel, beside the picker it points to", () => {
    const alert = createElement(MicCheckAlert, { message: MEDIA_MESSAGES.micNotHeard, canConfirm: false, confirm: noop, retry: noop });
    const props = { microphones: [{ deviceId: "built-in", label: "MacBook Air Microphone (Built-in)" }], micId: "built-in", onPick: noop, level: 0, isSilent: true, problem: null };
    const html = renderToStaticMarkup(createElement(MicPanel, props, alert));
    expect(html.indexOf('class="mic-check"')).toBeGreaterThan(html.indexOf("Microphone"));
    expect(html).toMatch(/^<div class="mic-panel">.*<div class="mic-check" role="alert">.*<\/div><\/div>$/);
  });
});
