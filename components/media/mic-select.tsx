"use client";

import type { Microphone } from "../../lib/media/devices.ts";

interface MicSelectProps {
  readonly microphones: readonly Microphone[];
  readonly value: string | null;
  readonly onChange: (deviceId: string) => void;
  readonly disabled?: boolean;
  readonly title?: string;
}

/** The microphone picker of the permissions check and the record page. */
export function MicSelect({ microphones, value, onChange, disabled = false, title }: MicSelectProps) {
  return (
    <select
      className="mic-select"
      aria-label="Microphone"
      value={value ?? ""}
      disabled={disabled || microphones.length === 0}
      title={title}
      onChange={(event) => onChange(event.target.value)}
    >
      {microphones.map((mic) => (
        <option key={mic.deviceId} value={mic.deviceId}>
          {mic.label}
        </option>
      ))}
    </select>
  );
}
