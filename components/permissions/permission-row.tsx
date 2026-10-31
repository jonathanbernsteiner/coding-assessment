import type { ReactNode } from "react";
import { CANDIDATE_TEXT } from "../candidate-texts.ts";
import { CameraIcon, MicIcon, MonitorIcon } from "../icons.tsx";
import { StateChip } from "../state-chip.tsx";

/** The three rows of the permissions check, each with its icon. */
export const PERMISSION_ROWS = {
  camera: { label: "Camera", icon: CameraIcon },
  microphone: { label: "Microphone", icon: MicIcon },
  screen: { label: "Screen sharing", icon: MonitorIcon },
} as const;

interface PermissionRowProps {
  readonly kind: keyof typeof PERMISSION_ROWS;
  readonly isReady: boolean;
  /** Next to the label: the microphone's device chevron. */
  readonly children?: ReactNode;
  /** Under the label: the microphone the walkthrough will use. */
  readonly detail?: string | null;
}

export function PermissionRow({ kind, isReady, children, detail = null }: PermissionRowProps) {
  const { label, icon: RowIcon } = PERMISSION_ROWS[kind];
  return (
    <li className="permission-row">
      <span className="permission-icon">
        <RowIcon />
      </span>
      <span className="permission-name">
        <span className="permission-title">
          <span className="permission-label">{label}</span>
          {children}
        </span>
        {detail === null ? null : (
          <span className="permission-detail" title={detail}>
            {detail}
          </span>
        )}
      </span>
      {isReady ? (
        <StateChip tone="green" mark="check" className="permission-state">{CANDIDATE_TEXT.ready}</StateChip>
      ) : (
        <StateChip tone="slate" className="permission-state">{CANDIDATE_TEXT.accessRequired}</StateChip>
      )}
    </li>
  );
}
