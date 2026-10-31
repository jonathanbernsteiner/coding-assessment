/** The permissions check's silent look at what the site may already use, and the screen it accepts. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PermissionsCheck } from "../components/permissions/permissions-check.tsx";
import { cameraAndMicAccess, type NavigatorLike } from "../lib/media/access.ts";
import { openEntireScreen, openScreenShare, preferredMicOf } from "../lib/media/devices.ts";
import { MEDIA_MESSAGES, NotEntireScreenError } from "../lib/media/messages.ts";

const CAMERA = { kind: "videoinput", label: "FaceTime HD Camera" };
const MIC = { kind: "audioinput", label: "MacBook Pro Microphone" };
const UNNAMED = [{ kind: "videoinput", label: "" }, { kind: "audioinput", label: "" }];

function navigatorWith(states: Readonly<Record<string, string>> | "unsupported" | null, devices: readonly { kind: string; label: string }[]): NavigatorLike {
  const permissions =
    states === null
      ? undefined
      : {
          query: async ({ name }: { readonly name: string }) => {
            const state = states === "unsupported" ? undefined : states[name];
            if (state === undefined) throw new TypeError(`'${name}' is not a valid permission name`);
            return { state };
          },
        };
  return { permissions, mediaDevices: { enumerateDevices: async () => devices } };
}

describe("camera and microphone the site may already use", () => {
  it("is granted when both are allowed and both devices are there", async () => {
    expect(await cameraAndMicAccess(navigatorWith({ camera: "granted", microphone: "granted" }, [CAMERA, MIC]))).toBe("granted");
  });

  it("asks when either one still needs the prompt, or a device is missing", async () => {
    expect(await cameraAndMicAccess(navigatorWith({ camera: "granted", microphone: "prompt" }, [CAMERA, MIC]))).toBe("prompt");
    expect(await cameraAndMicAccess(navigatorWith({ camera: "granted", microphone: "granted" }, [MIC]))).toBe("prompt");
    expect(await cameraAndMicAccess(navigatorWith({ camera: "prompt", microphone: "prompt" }, UNNAMED))).toBe("prompt");
  });

  it("says blocked when either one is", async () => {
    expect(await cameraAndMicAccess(navigatorWith({ camera: "denied", microphone: "granted" }, [CAMERA, MIC]))).toBe("denied");
  });

  it("falls back to the device names where the Permissions API does not know camera and microphone", async () => {
    expect(await cameraAndMicAccess(navigatorWith("unsupported", [CAMERA, MIC]))).toBe("granted");
    expect(await cameraAndMicAccess(navigatorWith(null, [CAMERA, MIC]))).toBe("granted");
    expect(await cameraAndMicAccess(navigatorWith("unsupported", UNNAMED))).toBe("unknown");
    expect(await cameraAndMicAccess({})).toBe("unknown");
  });

  it("starts the microphone picker on the remembered one while it is still connected, else the first", () => {
    const mics = [{ deviceId: "default", label: "Default" }, { deviceId: "usb", label: "USB" }];
    expect(preferredMicOf(mics, "usb")).toBe("usb");
    expect(preferredMicOf(mics, "gone")).toBe("default");
    expect(preferredMicOf([], null)).toBeNull();
  });
});

describe("the permissions check card", () => {
  it("starts with every row at Access required and the camera button, busy until the browser says what it allows", () => {
    const html = renderToStaticMarkup(createElement(PermissionsCheck, { onContinue: () => {} }));
    expect(html).toContain('aria-busy="true"');
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    expect(text).toBe("Permissions check Camera Access required Microphone Access required Screen sharing Access required Allow camera and microphone");
    // No line on what the browser's prompt will ask.
    expect(text).not.toContain("browser prompt");
  });
});

describe("which screen share counts", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A browser whose picker shares `surface` ("monitor" is Entire Screen). */
  function shareOf(surface: string) {
    const stop = vi.fn();
    const track = { getSettings: () => ({ displaySurface: surface }), stop };
    const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
    vi.stubGlobal("navigator", { mediaDevices: { getDisplayMedia: async () => stream } });
    return { stream, stop };
  }

  it("takes a window or a tab at the permissions check", async () => {
    const window = shareOf("window");
    await expect(openScreenShare()).resolves.toBe(window.stream);
    expect(window.stop).not.toHaveBeenCalled();
  });

  it("refuses a window on the record page and stops it, with the record page's own notice", async () => {
    const window = shareOf("window");
    await expect(openEntireScreen()).rejects.toBeInstanceOf(NotEntireScreenError);
    expect(window.stop).toHaveBeenCalled();
    const screen = shareOf("monitor");
    await expect(openEntireScreen()).resolves.toBe(screen.stream);
    expect(Object.values(MEDIA_MESSAGES).some((message) => message.includes("not a window or a tab"))).toBe(false);
  });
});
