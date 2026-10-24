/**
 * Browser only: whether this site may already use the camera and microphone, found out without
 * asking, so the permissions check can say Ready at once. Never opens a
 * stream (no camera light) and never shows a prompt.
 */

/** "granted": both allowed and both devices there. "unknown": the browser does not say. */
export type MediaAccess = "granted" | "denied" | "prompt" | "unknown";

interface PermissionsLike {
  query(descriptor: { readonly name: string }): Promise<{ readonly state: string }>;
}

interface DeviceInfoLike {
  readonly kind: string;
  readonly label: string;
}

interface MediaDevicesLike {
  enumerateDevices(): Promise<readonly DeviceInfoLike[]>;
}

/** The bits of `navigator` this reads; tests pass their own. */
export interface NavigatorLike {
  readonly permissions?: PermissionsLike;
  readonly mediaDevices?: MediaDevicesLike;
}

const NAMES = ["camera", "microphone"] as const;
const DEVICE_KINDS = ["videoinput", "audioinput"] as const;

/** Null when this browser's Permissions API does not know the name (older Firefox throws). */
async function stateOf(permissions: PermissionsLike, name: string): Promise<string | null> {
  try {
    return (await permissions.query({ name })).state;
  } catch {
    return null;
  }
}

async function permissionStates(navigator: NavigatorLike): Promise<readonly string[] | null> {
  if (navigator.permissions === undefined) return null;
  const { permissions } = navigator;
  const states = await Promise.all(NAMES.map((name) => stateOf(permissions, name)));
  return states.every((state): state is string => state !== null) ? states : null;
}

/** Labels are only filled in once the site may use the devices; empty kinds mean nothing to record with. */
async function labelledKinds(navigator: NavigatorLike): Promise<ReadonlySet<string> | null> {
  if (navigator.mediaDevices === undefined) return null;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return new Set(devices.filter((device) => device.label !== "").map((device) => device.kind));
  } catch {
    return null;
  }
}

/**
 * The Permissions API where it knows camera and microphone (Chrome, Edge, Safari, current Firefox);
 * elsewhere a silent probe: the device list carries names only once access was allowed.
 */
export async function cameraAndMicAccess(navigator: NavigatorLike): Promise<MediaAccess> {
  const [states, kinds] = await Promise.all([permissionStates(navigator), labelledKinds(navigator)]);
  const hasDevices = kinds !== null && DEVICE_KINDS.every((kind) => kinds.has(kind));
  if (states === null) return hasDevices ? "granted" : "unknown";
  if (states.includes("denied")) return "denied";
  if (states.every((state) => state === "granted")) return hasDevices ? "granted" : "prompt";
  return "prompt";
}
