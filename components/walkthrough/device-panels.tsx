"use client";

import { type ReactNode, useEffect, useRef } from "react";
import type { Microphone } from "../../lib/media/devices.ts";
import { MicIcon } from "../icons.tsx";
import { MicSelect } from "../media/mic-select.tsx";
import { RECORD_TEXT } from "./texts.ts";

const PERCENT = 100;

interface MicPanelProps {
  readonly microphones: readonly Microphone[];
  readonly micId: string | null;
  readonly onPick: (deviceId: string) => void;
  /** 0 to 1. */
  readonly level: number;
  readonly isSilent: boolean;
  /** Why the last pick did not switch (the current microphone stays on), else null. */
  readonly problem: string | null;
  /** The microphone check's alert (mic-check-alert.tsx), shown at the control it is about. */
  readonly children?: ReactNode;
}

/**
 * The compact microphone control in the record page's top bar: a mic icon, the picker and a thin level
 * meter. At its left, only when there is something to say: why the last pick did not switch, else the
 * "No sound?" line while the microphone is silent. The picker works while a question records: the
 * recording keeps one audio track across a switch (lib/media/mic-router.ts). The microphone check's
 * alert (children) drops down under the control.
 */
export function MicPanel({ microphones, micId, onPick, level, isSilent, problem, children }: MicPanelProps) {
  const percent = Math.round(level * PERCENT);
  return (
    <div className="mic-panel">
      {problem === null ? null : (
        <p className="mic-problem" role="alert" title={problem}>
          {problem}
        </p>
      )}
      {problem === null && isSilent ? (
        <p className="no-sound" role="status" title={RECORD_TEXT.noSound}>
          {RECORD_TEXT.noSound}
        </p>
      ) : null}
      <MicIcon />
      <MicSelect microphones={microphones} value={micId} onChange={onPick} />
      <div className="level-meter" role="meter" aria-label={RECORD_TEXT.micLevel} aria-valuemin={0} aria-valuemax={PERCENT} aria-valuenow={percent}>
        <span style={{ width: `${percent}%` }} />
      </div>
      {children}
    </div>
  );
}

interface CameraPreviewProps {
  readonly stream: MediaStream | null;
  readonly error: string | null;
  readonly onRetry: () => void;
}

/** What the camera records, inside the camera thumbnail. */
export function CameraPreview({ stream, error, onRetry }: CameraPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (videoRef.current !== null) videoRef.current.srcObject = stream;
  }, [stream]);

  if (error !== null) {
    return (
      <div className="camera-preview camera-error" role="alert">
        <p>{error}</p>
        <button type="button" className="button" onClick={onRetry}>Try again</button>
      </div>
    );
  }
  return (
    <div className="camera-preview">
      <video ref={videoRef} autoPlay muted playsInline aria-label="Your camera" />
    </div>
  );
}
