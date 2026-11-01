import type { ReactNode } from "react";
import { COMPANY } from "../../lib/assessment.ts";
import { BRAND_MARK } from "../candidate-frame.tsx";

interface RecordBarProps {
  /** The assessment's title. */
  readonly title: string;
  /** At the right: the microphone control, then the recording clock while recording. */
  readonly children: ReactNode;
}

export function RecordBar({ title, children }: RecordBarProps) {
  return (
    <header className="record-bar">
      <img className="record-bar-mark" src={BRAND_MARK} alt={COMPANY} />
      <h1 className="record-bar-title" title={title}>
        {title}
      </h1>
      <div className="record-bar-end">{children}</div>
    </header>
  );
}
