"use client";

import { useCallback, useEffect, useState } from "react";
import { logWarning } from "../../lib/log.ts";
import {
  activeMicId,
  listMicrophones,
  type Microphone,
  openCameraWithMic,
  openMicrophone,
  readPreferredMic,
  savePreferredMic,
  stopStream,
} from "../../lib/media/devices.ts";
import type { MicReading } from "../../lib/media/mic-health.ts";
import { cameraErrorMessage, MEDIA_MESSAGES, micErrorMessage } from "../../lib/media/messages.ts";
import { type AnalyserLike, browserMicRouter, type MicRouter, type MicSwitch, watchGestures } from "../../lib/media/mic-router.ts";

export interface CameraAndMic {
  /** Camera video plus the microphone's track, which stays the same track across a microphone switch. */
  readonly stream: MediaStream | null;
  readonly error: string | null;
  readonly microphones: readonly Microphone[];
  readonly micId: string | null;
  /** Why the last pick did not switch (the current microphone stays on), else null. */
  readonly micProblem: string | null;
  /** The level meter's tap on whichever microphone is on; null until open or without Web Audio. */
  readonly analyser: AnalyserLike | null;
  /** Why the microphone did not open with the camera (the camera is on without it), else null. */
  readonly micOpenError: string | null;
  /** The microphone as it is this instant, for the microphone check; null until camera and microphone are open. */
  readonly readMic: () => MicReading | null;
  readonly pickMic: (deviceId: string) => void;
  /** Opens the microphone again: the picked one, else the browser's default. */
  readonly retryMic: () => void;
  readonly retry: () => void;
}

interface OpenDevices {
  /** As getUserMedia gave it: camera video and the first microphone (or the camera alone, see micError). */
  readonly camera: MediaStream;
  /** Null where Web Audio can't carry the microphone: its raw track is recorded and it can't be switched. */
  readonly router: MicRouter | null;
  readonly stream: MediaStream;
  /** Why the microphone did not open with the camera; null when it did. */
  readonly micError: string | null;
}

async function openDevices(): Promise<OpenDevices> {
  const { stream: camera, micError } = await openCameraWithMic(readPreferredMic());
  const mic = camera.getAudioTracks().length === 0 ? null : new MediaStream(camera.getAudioTracks());
  const router = browserMicRouter(mic, openMicrophone);
  const stream = router === null ? camera : new MediaStream([...camera.getVideoTracks(), router.track]);
  if (micError !== null) logWarning("microphone did not open with the camera", micError);
  return { camera, router, stream, micError: micError === null ? null : micErrorMessage(micError) };
}

/** What the microphone check reads: the router's microphone and output, or the raw track without Web Audio. */
function readingOf(devices: OpenDevices | null): MicReading | null {
  if (devices === null) return null;
  if (devices.router === null) {
    const track = devices.stream.getAudioTracks()[0] ?? null;
    return { mic: track, recorded: track, isAudioRunning: true };
  }
  return { mic: devices.router.micTrack, recorded: devices.router.track, isAudioRunning: devices.router.isRunning };
}

/** The picked microphone again, and the browser's default when that one is gone. */
async function reopenOn(router: MicRouter, micId: string | null): Promise<MicSwitch> {
  const picked = micId === null ? null : await router.switchTo(micId);
  return picked === null || picked.kind === "failed" ? router.switchTo(null) : picked;
}

function closeDevices(devices: OpenDevices | null): void {
  devices?.router?.close();
  stopStream(devices?.camera ?? null);
}

/** A suspended AudioContext records silence: resume it now and on every click or key press (Safari, Chrome before a gesture). */
function useResumeOnGesture(router: MicRouter | null): void {
  useEffect(() => {
    if (router === null) return;
    router.resume();
    return watchGestures(document, () => router.resume());
  }, [router]);
}

/** A microphone plugged in or out mid walkthrough shows up in the picker. */
function useMicrophoneList(isOpen: boolean, onList: (microphones: readonly Microphone[]) => void): void {
  useEffect(() => {
    if (!isOpen) return;
    const devices = navigator.mediaDevices;
    const refresh = () => void listMicrophones().then(onList, (error: unknown) => logWarning("microphone list refresh failed", error));
    devices.addEventListener("devicechange", refresh);
    return () => devices.removeEventListener("devicechange", refresh);
  }, [isOpen, onList]);
}

interface DeviceState {
  readonly devices: OpenDevices | null;
  readonly error: string | null;
  readonly microphones: readonly Microphone[];
  readonly micId: string | null;
}

const CLOSED: DeviceState = { devices: null, error: null, microphones: [], micId: null };

/** Open while `isActive`, closed for good once it turns false (the walkthrough ended); a new `attempt` reopens after an error. */
function useOpenDevices(attempt: number, isActive: boolean): readonly [DeviceState, (update: (state: DeviceState) => DeviceState) => void] {
  const [state, setState] = useState<DeviceState>(CLOSED);

  useEffect(() => {
    if (!isActive) return;
    let isCancelled = false;
    let opened: OpenDevices | null = null;
    const open = async () => {
      try {
        const devices = await openDevices();
        if (isCancelled) return closeDevices(devices);
        opened = devices;
        const microphones = await listMicrophones().catch((error: unknown) => {
          logWarning("microphone list failed", error);
          return [];
        });
        if (!isCancelled) setState({ devices, error: null, microphones, micId: activeMicId(devices.camera) });
      } catch (caught: unknown) {
        if (!isCancelled) setState({ ...CLOSED, error: cameraErrorMessage(caught) });
      }
    };
    void open();
    return () => {
      isCancelled = true;
      closeDevices(opened);
      setState(CLOSED);
    };
  }, [attempt, isActive]);

  return [state, setState];
}

/**
 * Opens camera and microphone for the preview, the level meter and the recording, and closes them
 * once `isActive` turns false or the page goes. The microphone runs through Web Audio
 * (lib/media/mic-router.ts), so picking another one switches it while a question records without
 * cutting the take; the pick stays for the rest of the walkthrough and is remembered for a reload.
 * A microphone that fails to open leaves the camera on without it (micOpenError): the microphone
 * check (use-mic-check.ts) then holds the recording back until one is picked or opens again.
 */
export function useCameraAndMic(isActive: boolean): CameraAndMic {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useOpenDevices(attempt, isActive);
  const [micProblem, setMicProblem] = useState<string | null>(null);
  const router = state.devices?.router ?? null;
  useResumeOnGesture(router);
  const setMicrophones = useCallback((microphones: readonly Microphone[]) => setState((current) => ({ ...current, microphones })), [setState]);
  useMicrophoneList(state.devices !== null, setMicrophones);

  const pickMic = useCallback(async (deviceId: string) => {
    setMicProblem(null);
    const outcome = router === null ? null : await router.switchTo(deviceId);
    if (outcome?.kind === "switched") {
      savePreferredMic(deviceId);
      setState((current) => ({ ...current, micId: outcome.micId }));
    } else if (outcome?.kind !== "superseded") {
      logWarning("microphone switch failed", outcome === null ? "no Web Audio" : outcome.error);
      setMicProblem(MEDIA_MESSAGES.micSwitchFailed);
    }
  }, [router, setState]);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const micId = state.micId;
  const retryMic = useCallback(async () => {
    setMicProblem(null);
    // Without Web Audio the microphone is part of the camera stream: open both again.
    if (router === null) return retry();
    router.resume();
    const outcome = await reopenOn(router, micId);
    if (outcome.kind === "switched") setState((current) => ({ ...current, micId: outcome.micId }));
    // The check keeps saying it cannot hear the microphone; the log says why.
    if (outcome.kind === "failed") logWarning("microphone could not open again", outcome.error);
  }, [router, micId, retry, setState]);
  const devices = state.devices;
  const readMic = useCallback(() => readingOf(devices), [devices]);

  return {
    stream: devices?.stream ?? null,
    error: state.error,
    microphones: state.microphones,
    micId,
    micProblem,
    analyser: router?.analyser ?? null,
    micOpenError: devices?.micError ?? null,
    readMic,
    pickMic: (deviceId) => void pickMic(deviceId),
    retryMic: () => void retryMic(),
    retry,
  };
}
