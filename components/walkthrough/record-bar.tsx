import type { ReactNode } from "react";
import { COMPANY } from "../../lib/assessment.ts";

interface RecordBarProps {
  /** The assessment's title. */
  readonly title: string;
  /** At the right: the microphone control, then the recording clock while recording. */
  readonly children: ReactNode;
}

/** The record page's slim top bar, in place of the candidate topbar. */
export function RecordBar({ title, children }: RecordBarProps) {
  return (
    <header className="record-bar">
      <span className="record-bar-brand">{COMPANY}</span>
      <h1 className="record-bar-title" title={title}>
        {title}
      </h1>
      <div className="record-bar-end">{children}</div>
    </header>
  );
}
