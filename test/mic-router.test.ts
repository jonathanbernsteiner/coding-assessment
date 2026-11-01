/** Switching microphones while a question records: one Web Audio track for the recorder, the old microphone let go only after the new one feeds in. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MicPanel } from "../components/walkthrough/device-panels.tsx";
import { openMicrophone } from "../lib/media/devices.ts";
import { MEDIA_MESSAGES } from "../lib/media/messages.ts";
import { type AudioContextLike, browserMicRouter, createMicRouter, watchGestures } from "../lib/media/mic-router.ts";

afterEach(() => vi.unstubAllGlobals());

/** What happened, in order, across every fake: the order of connect, disconnect and stop is the point. */
type Log = string[];

class FakeTrack {
  isStopped = false;
  readonly log: Log;
  readonly name: string;
  readonly kind: "audio" | "video";
  readonly deviceId: string;
  constructor(log: Log, name: string, kind: "audio" | "video", deviceId = "") {
    this.log = log;
    this.name = name;
    this.kind = kind;
    this.deviceId = deviceId;
  }
  stop(): void {
    this.isStopped = true;
    this.log.push(`stop ${this.name}`);
  }
  getSettings(): MediaTrackSettings {
    return { deviceId: this.deviceId };
  }
}

function fakeStream(...tracks: FakeTrack[]): MediaStream {
  return {
    getTracks: () => tracks,
    getAudioTracks: () => tracks.filter((track) => track.kind === "audio"),
    getVideoTracks: () => tracks.filter((track) => track.kind === "video"),
  } as unknown as MediaStream;
}

class FakeNode {
  readonly targets: FakeNode[] = [];
  readonly log: Log;
  readonly name: string;
  constructor(log: Log, name: string) {
    this.log = log;
    this.name = name;
  }
  connect(target: FakeNode): void {
    this.targets.push(target);
    this.log.push(`connect ${this.name} to ${target.name}`);
  }
  disconnect(): void {
    this.targets.length = 0;
    this.log.push(`disconnect ${this.name}`);
  }
}

class FakeAnalyser extends FakeNode {
  fftSize = 2048;
  getFloatTimeDomainData(): void {}
}

class FakeContext implements AudioContextLike {
  state = "suspended";
  refusesSources = false;
  resumed = 0;
  isClosed = false;
  readonly outputTrack: FakeTrack;
  readonly destination: FakeNode & { stream: MediaStream };
  readonly analyser: FakeAnalyser;
  readonly log: Log;

  constructor(log: Log) {
    this.log = log;
    this.outputTrack = new FakeTrack(log, "recorded", "audio");
    this.destination = Object.assign(new FakeNode(log, "destination"), { stream: fakeStream(this.outputTrack) });
    this.analyser = new FakeAnalyser(log, "analyser");
  }
  createMediaStreamSource(stream: MediaStream): FakeNode {
    if (this.refusesSources) throw new DOMException("Different sample rates", "NotSupportedError");
    const name = (stream.getAudioTracks()[0] as unknown as FakeTrack).name;
    return new FakeNode(this.log, `source ${name}`);
  }
  createMediaStreamDestination() {
    return this.destination;
  }
  createAnalyser(): FakeAnalyser {
    return this.analyser;
  }
  async resume(): Promise<void> {
    this.resumed += 1;
  }
  async close(): Promise<void> {
    this.isClosed = true;
  }
}

/** The key of the browser's default microphone in the opener below (switchTo(null)). */
const DEFAULT_MIC = "(default)";

/** A getUserMedia for one microphone that answers when the test says so. */
function deferredOpener(log: Log) {
  const pending = new Map<string, { resolve: (stream: MediaStream) => void; reject: (error: unknown) => void }>();
  const openMic = vi.fn(
    (deviceId: string | null) =>
      new Promise<MediaStream>((resolve, reject) => {
        pending.set(deviceId ?? DEFAULT_MIC, { resolve, reject });
      }),
  );
  return {
    openMic,
    /** `reportedId` is what the track's settings say; some browsers leave it empty. */
    grant: (deviceId: string, reportedId = deviceId) => {
      const track = new FakeTrack(log, deviceId, "audio", reportedId);
      pending.get(deviceId)?.resolve(fakeStream(track));
      return track;
    },
    refuse: (deviceId: string, error: unknown) => pending.get(deviceId)?.reject(error),
  };
}

function setup() {
  const log: Log = [];
  const context = new FakeContext(log);
  const builtIn = new FakeTrack(log, "built-in", "audio", "built-in");
  const camera = new FakeTrack(log, "camera", "video");
  const opener = deferredOpener(log);
  const router = createMicRouter({ context, mic: fakeStream(builtIn, camera), openMic: opener.openMic });
  log.length = 0;
  return { log, context, builtIn, camera, opener, router };
}

describe("microphone router", () => {
  it("feeds the first microphone into the recorded track and the meter's analyser", () => {
    const { context, router } = setup();
    expect(router.track).toBe(context.outputTrack);
    expect(router.analyser).toBe(context.analyser);
    expect(context.analyser.fftSize).toBe(1024);
  });

  it("switches mid recording: the new microphone feeds in before the old one is disconnected and stopped, the recorded track never changes", async () => {
    const { log, context, builtIn, camera, opener, router } = setup();
    const switching = router.switchTo("usb");
    const usb = opener.grant("usb");

    expect(await switching).toEqual({ kind: "switched", micId: "usb" });
    expect(opener.openMic).toHaveBeenCalledWith("usb");
    expect(log).toEqual(["connect source usb to destination", "connect source usb to analyser", "disconnect source built-in", "stop built-in"]);
    expect(router.track).toBe(context.outputTrack);
    expect(context.outputTrack.isStopped).toBe(false);
    expect(builtIn.isStopped).toBe(true);
    expect(camera.isStopped).toBe(false);
    expect(usb.isStopped).toBe(false);
  });

  it("keeps the current microphone on when the new one fails to open (unplugged, blocked)", async () => {
    const { log, builtIn, opener, router } = setup();
    const switching = router.switchTo("unplugged");
    const error = new DOMException("Requested device not found", "NotFoundError");
    opener.refuse("unplugged", error);

    expect(await switching).toEqual({ kind: "failed", error });
    expect(log).toEqual([]);
    expect(builtIn.isStopped).toBe(false);
  });

  it("keeps the current microphone on and lets go of the new one when Web Audio refuses it", async () => {
    const { log, context, builtIn, opener, router } = setup();
    context.refusesSources = true;
    const switching = router.switchTo("usb");
    opener.grant("usb");

    expect((await switching).kind).toBe("failed");
    expect(log).toEqual(["stop usb"]);
    expect(builtIn.isStopped).toBe(false);
  });

  it("applies only the latest pick when two overlap: the slower earlier one is stopped", async () => {
    const { log, builtIn, opener, router } = setup();
    const first = router.switchTo("usb");
    const second = router.switchTo("headset");
    opener.grant("headset");
    expect(await second).toEqual({ kind: "switched", micId: "headset" });
    const usb = opener.grant("usb");

    expect(await first).toEqual({ kind: "superseded" });
    expect(usb.isStopped).toBe(true);
    expect(builtIn.isStopped).toBe(true);
    expect(log.at(-1)).toBe("stop usb");
  });

  it("does not report a failure of a pick that a newer one already replaced", async () => {
    const { opener, router } = setup();
    const first = router.switchTo("usb");
    void router.switchTo("headset");
    opener.refuse("usb", new DOMException("Busy", "NotReadableError"));
    expect(await first).toEqual({ kind: "superseded" });
  });

  it("falls back to the picked id when the browser does not say which device a track is", async () => {
    const { opener, router } = setup();
    const switching = router.switchTo("usb");
    opener.grant("usb", "");
    expect(await switching).toEqual({ kind: "switched", micId: "usb" });
  });

  it("closes: stops the microphone and the recorded track, closes the context, and ignores a switch that lands after", async () => {
    const { context, builtIn, camera, opener, router } = setup();
    const late = router.switchTo("usb");
    router.close();
    router.close();
    const usb = opener.grant("usb");

    expect(await late).toEqual({ kind: "superseded" });
    expect(usb.isStopped).toBe(true);
    expect(builtIn.isStopped).toBe(true);
    expect(camera.isStopped).toBe(false);
    expect(context.outputTrack.isStopped).toBe(true);
    expect(context.isClosed).toBe(true);
  });

  it("names the microphone feeding in now, which the check reads: its track can end while the recorded one stays live", async () => {
    const { builtIn, context, opener, router } = setup();
    expect(router.micTrack).toBe(builtIn);
    const switching = router.switchTo("usb");
    const usb = opener.grant("usb");
    await switching;
    expect(router.micTrack).toBe(usb);
    expect(router.track).toBe(context.outputTrack);
  });

  it("starts without a microphone when none opened, then feeds in the browser's default on switchTo(null)", async () => {
    const log: Log = [];
    const context = new FakeContext(log);
    const opener = deferredOpener(log);
    const router = createMicRouter({ context, mic: null, openMic: opener.openMic });
    expect(router.micTrack).toBeNull();
    expect(router.track).toBe(context.outputTrack);

    const switching = router.switchTo(null);
    const fallback = opener.grant(DEFAULT_MIC, "default");
    expect(await switching).toEqual({ kind: "switched", micId: "default" });
    expect(opener.openMic).toHaveBeenCalledWith(null);
    expect(router.micTrack).toBe(fallback);
    expect(log).toEqual([`connect source ${DEFAULT_MIC} to destination`, `connect source ${DEFAULT_MIC} to analyser`]);
    router.close();
    expect(fallback.isStopped).toBe(true);
  });

  it("says whether the context runs: a suspended or interrupted one carries no sound", () => {
    const { context, router } = setup();
    expect(router.isRunning).toBe(false);
    context.state = "running";
    expect(router.isRunning).toBe(true);
    context.state = "interrupted";
    expect(router.isRunning).toBe(false);
    context.state = "running";
    router.close();
    expect(router.isRunning).toBe(false);
  });

  it("resumes a suspended context on a gesture, never a running or closed one", () => {
    const { context, router } = setup();
    router.resume();
    expect(context.resumed).toBe(1);
    context.state = "running";
    router.resume();
    expect(context.resumed).toBe(1);
    context.state = "interrupted";
    router.close();
    router.resume();
    expect(context.resumed).toBe(1);
  });
});

describe("gestures and the browser pieces", () => {
  it("calls back on every click, key press and pointer down until cleaned up", () => {
    const page = new EventTarget();
    const onGesture = vi.fn();
    const stop = watchGestures(page, onGesture);
    ["pointerdown", "keydown", "click", "scroll"].forEach((name) => page.dispatchEvent(new Event(name)));
    expect(onGesture).toHaveBeenCalledTimes(3);
    stop();
    page.dispatchEvent(new Event("click"));
    expect(onGesture).toHaveBeenCalledTimes(3);
  });

  it("opens exactly the picked microphone, audio only, so an unplugged one fails instead of falling back", async () => {
    const getUserMedia = vi.fn(async () => fakeStream());
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    await openMicrophone("usb");
    expect(getUserMedia).toHaveBeenCalledWith({ audio: { deviceId: { exact: "usb" } } });
    await openMicrophone(null);
    expect(getUserMedia).toHaveBeenLastCalledWith({ audio: true });
  });

  it("records the raw microphone where the browser has no Web Audio", () => {
    vi.stubGlobal("AudioContext", undefined);
    expect(browserMicRouter(fakeStream(), openMicrophone)).toBeNull();
  });

  it("records the raw microphone and closes the context when Web Audio refuses the first microphone", () => {
    const contexts: FakeContext[] = [];
    vi.stubGlobal(
      "AudioContext",
      class extends FakeContext {
        constructor() {
          super([]);
          this.refusesSources = true;
          contexts.push(this);
        }
      },
    );
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(browserMicRouter(fakeStream(new FakeTrack([], "built-in", "audio")), openMicrophone)).toBeNull();
    expect(contexts[0]?.isClosed).toBe(true);
  });
});

describe("the record page's microphone panel", () => {
  const props = {
    microphones: [{ deviceId: "built-in", label: "MacBook Pro Microphone" }, { deviceId: "usb", label: "USB Microphone" }],
    micId: "built-in",
    onPick: () => undefined,
    level: 0,
    isSilent: true,
    problem: null,
  };

  it("keeps the picker open to use while recording and the hint word for word", () => {
    const html = renderToStaticMarkup(createElement(MicPanel, props));
    expect(html).not.toContain("disabled");
    expect(html).not.toContain("can&#x27;t be changed while recording");
    expect(html).toContain("No sound? Pick another microphone and check it isn&#x27;t muted.");
    // Only while silent.
    expect(html).toContain('<p class="no-sound" role="status"');
    expect(renderToStaticMarkup(createElement(MicPanel, { ...props, isSilent: false }))).not.toContain("No sound?");
    expect(html).not.toContain('role="alert"');
  });

  it("says when a pick did not switch, in the hint's place", () => {
    const html = renderToStaticMarkup(createElement(MicPanel, { ...props, problem: MEDIA_MESSAGES.micSwitchFailed }));
    expect(html).toContain(`<p class="mic-problem" role="alert" title="We couldn&#x27;t switch to that microphone, so the current one stays on.">We couldn&#x27;t switch to that microphone, so the current one stays on.</p>`);
    expect(html).not.toContain("No sound?");
  });
});
