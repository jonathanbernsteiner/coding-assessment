/** Browser only: camera, microphone and screen access for the permissions check and the record page. */
import { MediaUnsupportedError, NotEntireScreenError } from "./messages.ts";

/** A small camera picture is plenty next to the screen recording. */
const CAMERA_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 640 },
  height: { ideal: 480 },
  frameRate: { ideal: 24 },
};
const PREFERRED_MIC_KEY = "assess.walkthrough.microphone";

export interface Microphone {
  readonly deviceId: string;
  readonly label: string;
}

function mediaDevices(): MediaDevices {
  if (typeof navigator === "undefined" || navigator.mediaDevices === undefined) throw new MediaUnsupportedError();
  return navigator.mediaDevices;
}

/** Camera and microphone in one stream. A remembered microphone is preferred, not required. */
export async function openCameraAndMic(micId: string | null): Promise<MediaStream> {
  const audio: MediaTrackConstraints | boolean = micId === null ? true : { deviceId: { ideal: micId } };
  return mediaDevices().getUserMedia({ video: CAMERA_CONSTRAINTS, audio });
}

/** What the record page opened: camera and microphone, or the camera alone and why the microphone failed. */
export interface CameraOpening {
  readonly stream: MediaStream;
  /** Null when the microphone came with the camera. */
  readonly micError: unknown;
}

/**
 * The record page's camera and microphone. When the pair fails but the camera alone opens, the
 * microphone is what failed: the camera stays on and the microphone check says so, instead of a
 * camera error. When the camera alone fails too, the pair's error is thrown as before.
 */
export async function openCameraWithMic(micId: string | null): Promise<CameraOpening> {
  try {
    return { stream: await openCameraAndMic(micId), micError: null };
  } catch (pairError: unknown) {
    const camera = await mediaDevices().getUserMedia({ video: CAMERA_CONSTRAINTS, audio: false }).catch(() => {
      throw pairError;
    });
    return { stream: camera, micError: pairError };
  }
}

/**
 * One microphone on its own, exactly the one picked: an unplugged one fails instead of falling back
 * to another. Null asks for the browser's default microphone, whichever that is now.
 */
export async function openMicrophone(deviceId: string | null): Promise<MediaStream> {
  return mediaDevices().getUserMedia({ audio: deviceId === null ? true : { deviceId: { exact: deviceId } } });
}

/**
 * Asks for a screen share with the entire screen preselected, and takes whatever is shared: the
 * permissions check accepts a window or a tab.
 */
export async function openScreenShare(): Promise<MediaStream> {
  const devices = mediaDevices();
  if (typeof devices.getDisplayMedia !== "function") throw new MediaUnsupportedError();
  const options: DisplayMediaStreamOptions & { monitorTypeSurfaces?: "include"; surfaceSwitching?: "exclude" } = {
    video: { displaySurface: "monitor" },
    audio: false,
    monitorTypeSurfaces: "include",
    surfaceSwitching: "exclude",
  };
  return devices.getDisplayMedia(options);
}

/** The record page's share: the entire screen only, a window or a tab is refused (browsers that do not say are trusted). */
export async function openEntireScreen(): Promise<MediaStream> {
  const stream = await openScreenShare();
  const surface = stream.getVideoTracks()[0]?.getSettings().displaySurface;
  if (surface !== undefined && surface !== "monitor") {
    stopStream(stream);
    throw new NotEntireScreenError();
  }
  return stream;
}

/** Labels are only filled in once access was granted. */
export async function listMicrophones(): Promise<readonly Microphone[]> {
  const devices = await mediaDevices().enumerateDevices();
  return devices
    .filter((device) => device.kind === "audioinput")
    .map((device, index) => ({ deviceId: device.deviceId, label: device.label || `Microphone ${index + 1}` }));
}

/** The remembered microphone when it is still connected, else the browser's first (its default). */
export function preferredMicOf(microphones: readonly Microphone[], remembered: string | null): string | null {
  return microphones.find((mic) => mic.deviceId === remembered)?.deviceId ?? microphones[0]?.deviceId ?? null;
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}

/** The microphone a stream actually uses, to preselect it in the picker. */
export function activeMicId(stream: MediaStream | null): string | null {
  return stream?.getAudioTracks()[0]?.getSettings().deviceId ?? null;
}

/** Storage can be blocked (private windows, policies); the picker then simply starts on the default. */
export function readPreferredMic(): string | null {
  try {
    return window.localStorage.getItem(PREFERRED_MIC_KEY);
  } catch {
    return null;
  }
}

export function savePreferredMic(deviceId: string): void {
  try {
    window.localStorage.setItem(PREFERRED_MIC_KEY, deviceId);
  } catch {
    // Not remembering the choice only means picking it again on the record page.
  }
}
