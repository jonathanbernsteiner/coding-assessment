import { formatDeadline } from "../lib/invite/deadline.ts";
import { formatTimeLimit } from "../lib/invite/timer.ts";
import { CANDIDATE_TEXT } from "./candidate-texts.ts";
import { ArrowLeftIcon } from "./icons.tsx";

interface AssessmentHeaderProps {
  /** The challenge's title: "Library Loans". */
  readonly title: string;
  /** Who assigns it: Settings > Organisation's company name. */
  readonly company: string;
  readonly deadlineIso: string;
  readonly timeLimitMs: number;
  /** The back arrow at the top left, here with its word; left out where the page has none. */
  readonly backHref?: string;
}

/** "Library Loans" plus "Assigned by: Coding Assessment • Time Limit: 30 min • Deadline: ... at 11:59 PM PT". */
export function AssessmentHeader({ title, company, deadlineIso, timeLimitMs, backHref }: AssessmentHeaderProps) {
  const parts = [
    `Assigned by: ${company}`,
    `Time Limit: ${formatTimeLimit(timeLimitMs)}`,
    `Deadline: ${formatDeadline(new Date(deadlineIso))}`,
  ];
  return (
    <div className="assessment-header">
      {backHref ? (
        <a className="back-link" href={backHref}>
          <ArrowLeftIcon />
          <span>{CANDIDATE_TEXT.backToDashboard}</span>
        </a>
      ) : null}
      <h1>{title}</h1>
      <p className="meta">{parts.join(" • ")}</p>
    </div>
  );
}
