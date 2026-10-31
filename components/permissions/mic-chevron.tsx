"use client";

import type { Microphone } from "../../lib/media/devices.ts";
import { ChevronDownIcon } from "../icons.tsx";
import { MicSelect } from "../media/mic-select.tsx";

interface MicChevronProps {
  readonly microphones: readonly Microphone[];
  readonly value: string | null;
  readonly onChange: (deviceId: string) => void;
}

/** The microphone the picker shows as chosen: the picked one, else the first, as the dropdown does. */
export function chosenMicLabel(microphones: readonly Microphone[], micId: string | null): string | null {
  return (microphones.find((mic) => mic.deviceId === micId) ?? microphones[0])?.label ?? null;
}

/**
 * Folds the microphone picker into a small chevron next to "Microphone". The dropdown's own
 * trigger lies invisibly over the chevron, so a click or the keyboard opens the device list; the
 * chosen device's name is shown under the label by the row.
 */
export function MicChevron({ microphones, value, onChange }: MicChevronProps) {
  return (
    <span className="mic-chevron">
      <ChevronDownIcon />
      <MicSelect microphones={microphones} value={value} onChange={onChange} title={chosenMicLabel(microphones, value) ?? "Choose a microphone"} />
    </span>
  );
}
