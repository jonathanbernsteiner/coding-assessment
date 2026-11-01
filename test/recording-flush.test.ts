/** A reload or a hidden tab must not lose an answer's last seconds: flush on leave, before Next, keepalive uploads. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { KEEPALIVE_MAX_BYTES, uploadChunk } from "../lib/walkthrough/client/api.ts";
import { watchPageLeave } from "../lib/walkthrough/client/page-leave.ts";
import { NoMicrophoneError } from "../lib/media/messages.ts";
import { type RecordedChunk, startTakeRecorder } from "../lib/walkthrough/client/take-recorder.ts";

afterEach(() => vi.unstubAllGlobals());

/** Just enough MediaRecorder: start, requestData hands over a chunk, stop hands over the rest. */
class FakeMediaRecorder {
  static readonly made: FakeMediaRecorder[] = [];
  readonly stream: FakeMediaStream;
  state: RecordingState = "inactive";
  requested = 0;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(stream: FakeMediaStream) {
    this.stream = stream;
    FakeMediaRecorder.made.push(this);
  }

  start(): void {
    this.state = "recording";
  }

  requestData(): void {
    this.requested += 1;
    this.ondataavailable?.({ data: new Blob([`part ${this.requested}`]) });
  }

  stop(): void {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["last"]) });
    this.onstop?.();
  }
}

interface FakeTrack {
  readonly kind: "audio" | "video";
  readonly readyState: MediaStreamTrackState;
}

class FakeMediaStream {
  readonly tracks: readonly FakeTrack[];
  constructor(tracks: readonly FakeTrack[] = []) {
    this.tracks = tracks;
  }
  getVideoTracks = () => this.tracks.filter((track) => track.kind === "video");
  getAudioTracks = () => this.tracks.filter((track) => track.kind === "audio");
}

const screenVideo: FakeTrack = { kind: "video", readyState: "live" };
const cameraVideo: FakeTrack = { kind: "video", readyState: "live" };
const liveMic: FakeTrack = { kind: "audio", readyState: "live" };
const endedMic: FakeTrack = { kind: "audio", readyState: "ended" };
const takeStreams = (...mics: FakeTrack[]) =>
  ({ screen: new FakeMediaStream([screenVideo]), camera: new FakeMediaStream([cameraVideo, ...mics]) }) as unknown as { screen: MediaStream; camera: MediaStream };

describe("a take's microphone", () => {
  it("records the screen with the live microphone and the camera on its own", () => {
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    vi.stubGlobal("MediaStream", FakeMediaStream);
    FakeMediaRecorder.made.length = 0;
    startTakeRecorder(takeStreams(endedMic, liveMic), { screen: "video/webm", camera: "video/webm" }, () => undefined, () => undefined);
    expect(FakeMediaRecorder.made.map((made) => made.stream.tracks)).toEqual([[screenVideo, liveMic], [cameraVideo]]);
  });

  it.each([
    ["an ended microphone track (Chrome leaves it out of the file)", [endedMic]],
    ["no microphone track at all", []],
  ])("refuses to start with %s, before any recorder runs", (_, mics) => {
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    vi.stubGlobal("MediaStream", FakeMediaStream);
    FakeMediaRecorder.made.length = 0;
    expect(() => startTakeRecorder(takeStreams(...mics), { screen: "video/webm", camera: "video/webm" }, () => undefined, () => undefined)).toThrow(NoMicrophoneError);
    expect(FakeMediaRecorder.made).toEqual([]);
  });
});

describe("take recorder flush", () => {
  it("asks both recorders for their data now and hands it over as the next chunk of each track", async () => {
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    vi.stubGlobal("MediaStream", FakeMediaStream);
    FakeMediaRecorder.made.length = 0;
    const chunks: RecordedChunk[] = [];
    const streams = takeStreams(liveMic);
    const recorder = startTakeRecorder(streams, { screen: "video/webm", camera: "video/webm" }, (chunk) => chunks.push(chunk), () => undefined);

    recorder.flush();
    await recorder.stop();
    recorder.flush(); // stopped: nothing more to hand over

    expect(FakeMediaRecorder.made.map((made) => made.requested)).toEqual([1, 1]);
    expect(chunks.map(({ track, seq }) => `${track} ${seq}`)).toEqual(["screen 0", "camera 0", "screen 1", "camera 1"]);
  });
});

describe("page leave", () => {
  it("flushes before unload, on pagehide and when the page is hidden, and stops watching on cleanup", () => {
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { visibilityState: "visible" as DocumentVisibilityState });
    const flush = vi.fn();
    const stop = watchPageLeave({ window: win, document: doc }, flush);

    win.dispatchEvent(new Event("beforeunload"));
    win.dispatchEvent(new Event("pagehide"));
    doc.dispatchEvent(new Event("visibilitychange")); // became visible: no flush
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(flush).toHaveBeenCalledTimes(3);

    stop();
    win.dispatchEvent(new Event("pagehide"));
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(flush).toHaveBeenCalledTimes(3);
  });
});

describe("chunk upload", () => {
  it("lets chunks that fit the browser's keepalive budget outlive the page, larger ones go up normally", async () => {
    const fetchMock = vi.fn(async () => Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const chunk = { take: 1, track: "screen" as const, seq: 3 };

    await uploadChunk("a".repeat(64), chunk, new Blob([new Uint8Array(KEEPALIVE_MAX_BYTES)]));
    await uploadChunk("a".repeat(64), chunk, new Blob([new Uint8Array(KEEPALIVE_MAX_BYTES + 1)]));

    const keepalive = fetchMock.mock.calls.map((call) => (call as unknown as [string, RequestInit])[1].keepalive);
    expect(keepalive).toEqual([true, false]);
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toContain("take=1&track=screen&seq=3");
  });
});
