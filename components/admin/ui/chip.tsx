import type { ReactNode } from "react";
import { type ChipStatus, type ChipTone, chipToneOf, STATUS_CHIPS } from "./chip-tones.ts";
import { classNames } from "./class-names.ts";

interface ChipProps {
  readonly tone?: ChipTone;
  /** An icon before the label, e.g. a pin for a location. */
  readonly icon?: ReactNode;
  readonly dot?: boolean;
  /** Shown on hover: what the chip counts or means. */
  readonly title?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/** A small tag: a status, a count, a header fact such as the location. 20 px, 4 px corners, 12 px 500. */
export function Chip({ tone = "neutral", icon, dot = false, title, className, children }: ChipProps) {
  return (
    <span className={classNames("ui-chip", `ui-chip--${chipToneOf(tone)}`, dot && "ui-chip--dot", className)} title={title}>
      {icon}
      {children}
    </span>
  );
}

interface StatusChipProps {
  readonly status: ChipStatus;
  /** Overrides the standard label. */
  readonly label?: string;
}

/** The class of every status chip. */
export const STATUS_CHIP_CLASS = "ui-chip--status";

/** Not started, In progress, Review pending, Reviewed or Expired. A candidate's status: StatusChipView in status-chip.tsx. */
export function StatusChip({ status, label }: StatusChipProps) {
  const look = STATUS_CHIPS[status];
  return (
    <Chip tone={look.tone} className={STATUS_CHIP_CLASS}>
      {label ?? look.label}
    </Chip>
  );
}
