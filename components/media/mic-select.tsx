"use client";

import type { Microphone } from "../../lib/media/devices.ts";
import { Dropdown } from "../dropdown.tsx";

interface MicSelectProps {
  readonly microphones: readonly Microphone[];
  readonly value: string | null;
  readonly onChange: (deviceId: string) => void;
  readonly disabled?: boolean;
  readonly title?: string;
}

const LABEL = "Microphone";

/** The microphone picker of the permissions check and the record page: the custom dropdown, named "Microphone" for the harness. */
export function MicSelect({ microphones, value, onChange, disabled = false, title }: MicSelectProps) {
  const options = microphones.map((mic) => ({ id: mic.deviceId, label: mic.label }));
  const current = value ?? options[0]?.id ?? "";
  return <Dropdown label={LABEL} options={options} value={current} onChange={onChange} disabled={disabled || microphones.length === 0} title={title} nativeClassName="mic-select" />;
}
