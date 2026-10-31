"use client";

import { useEffect, useState } from "react";
import { cameraAndMicAccess } from "../../lib/media/access.ts";
import {
  activeMicId,
  listMicrophones,
  type Microphone,
  openCameraAndMic,
  openScreenShare,
  preferredMicOf,
  readPreferredMic,
  savePreferredMic,
  stopStream,
} from "../../lib/media/devices.ts";
import { cameraErrorMessage, screenErrorMessage } from "../../lib/media/messages.ts";

export interface PermissionsSetup {
  readonly isCameraReady: boolean;
  readonly isScreenReady: boolean;
  readonly microphones: readonly Microphone[];
  readonly micId: string | null;
  readonly error: string | null;
  readonly isBusy: boolean;
  /** Still finding out what the site may already use (a moment after the page opens). */
  readonly isCheckingAccess: boolean;
  readonly setUpCamera: () => void;
  readonly setUpScreen: () => void;
  readonly pickMic: (deviceId: string) => void;
}

interface CameraState {
  readonly isReady: boolean;
  readonly microphones: readonly Microphone[];
  readonly micId: string | null;
}

const NOT_READY: CameraState = { isReady: false, microphones: [], micId: null };

/**
 * Camera and microphone this site may already use show Ready as the page opens: the
 * device list is read without opening a stream. Anything less (not allowed yet, blocked, unknown,
 * the check failing) leaves the button, whose click asks and explains.
 */
function useAlreadyAllowed(onAllowed: (camera: CameraState) => void): boolean {
  const [isChecking, setChecking] = useState(true);
  useEffect(() => {
    let isCurrent = true;
    const check = async () => {
      if ((await cameraAndMicAccess(navigator)) !== "granted") return;
      const microphones = await listMicrophones();
      if (isCurrent) onAllowed({ isReady: true, microphones, micId: preferredMicOf(microphones, readPreferredMic()) });
    };
    check()
      .catch(() => undefined)
      .finally(() => {
        if (isCurrent) setChecking(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [onAllowed]);
  return isChecking;
}

/** Streams are only opened to get the browser's permission and stopped again right away. */
export function usePermissionsSetup(): PermissionsSetup {
  const [camera, setCamera] = useState<CameraState>(NOT_READY);
  const [isScreenReady, setScreenReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const isCheckingAccess = useAlreadyAllowed(setCamera);

  const run = async (work: () => Promise<void>, toMessage: (error: unknown) => string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (caught: unknown) {
      setError(toMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const askCamera = async () => {
    const stream = await openCameraAndMic(readPreferredMic());
    stopStream(stream);
    setCamera({ isReady: true, microphones: await listMicrophones(), micId: activeMicId(stream) });
  };

  const setUpCamera = () => void run(askCamera, cameraErrorMessage);

  // A window or a tab is fine here; only the record page needs the entire screen.
  const setUpScreen = () =>
    void run(async () => {
      stopStream(await openScreenShare());
      setScreenReady(true);
    }, screenErrorMessage);

  const pickMic = (deviceId: string) => {
    savePreferredMic(deviceId);
    setCamera((current) => ({ ...current, micId: deviceId }));
  };

  return {
    isCameraReady: camera.isReady,
    isScreenReady,
    microphones: camera.microphones,
    micId: camera.micId,
    error,
    isBusy,
    isCheckingAccess,
    setUpCamera,
    setUpScreen,
    pickMic,
  };
}
