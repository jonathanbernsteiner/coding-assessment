import type { ReactNode } from "react";
import { CheckIcon } from "./icons.tsx";

export type StateTone = "slate" | "green" | "amber";

/** What sits before the word: the check of a finished step, the dot of a live state, or nothing. */
export type StateMark = "check" | "dot" | "none";

interface StateChipProps {
  readonly tone: StateTone;
  readonly mark?: StateMark;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * Every state on the candidate pages in one look: Ready is green with a check, Connected green with a dot,
 * Booting… slate with a dot, Not connected amber with a dot, Access required slate without a mark.
 */
export function StateChip({ tone, mark = "none", className, children }: StateChipProps) {
  return (
    <span className={["chip", `chip-${tone}`, "state-chip", className].filter(Boolean).join(" ")}>
      {mark === "check" ? <CheckIcon /> : null}
      {mark === "dot" ? <span className="chip-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
