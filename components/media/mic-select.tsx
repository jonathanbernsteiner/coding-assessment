"use client";

import type { Microphone } from "../../lib/media/devices.ts";
import { Dropdown } from "../dropdown.tsx";

interface MicSelectProps {
  readonly microphones: readonly Microphone[];
  readonly value: string | null;
  readonly onChange: (deviceId: string) => void;
  readonly title?: string;
}

const LABEL = "Microphone";

/**
 * The microphone picker of the permissions check and the record page: the custom dropdown, named
 * "Microphone" for the harness. Without a value it shows the first microphone, and picking that one
 * still counts: on the record page no microphone is open then, and the pick is how to open one.
 */
export function MicSelect({ microphones, value, onChange, title }: MicSelectProps) {
  const options = microphones.map((mic) => ({ id: mic.deviceId, label: mic.label }));
  return <Dropdown label={LABEL} options={options} value={value ?? ""} onChange={onChange} disabled={microphones.length === 0} title={title} nativeClassName="mic-select" />;
}
