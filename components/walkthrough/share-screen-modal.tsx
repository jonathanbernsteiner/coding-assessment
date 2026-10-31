import { formatClock } from "../../lib/walkthrough/timing.ts";
import type { ShareProblem } from "./use-screen-share.ts";

export type ShareMode = "start" | "resume" | "interrupted";

/** The record page's share modal: title, preparation clock, refusal and buttons. */
export const SHARE_TEXT = {
  title: "Share the whole screen",
  records: "Share the whole screen, not a window or tab, so reviewers see everything you do.",
  exploreRunning: (left: string) => `The preparation countdown has started: ${left} remaining.`,
  exploreUp: "The preparation countdown is over, so recording begins once the screen is shared.",
  singleWindow: 'That was only one window. Please pick the whole screen so the recording shows everything you present.',
  share: "Share whole screen",
  tryAgain: "Try again",
} as const;

interface ShareScreenModalProps {
  readonly mode: ShareMode;
  /** The question the recording continues with, 1 based. */
  readonly nextQuestion: number;
  readonly questionCount: number;
  /** Explore time left before recording starts by itself. */
  readonly exploreLeftMs: number;
  readonly problem: ShareProblem | null;
  readonly isAsking: boolean;
  readonly onShare: () => void;
}

type LeadProps = Pick<ShareScreenModalProps, "mode" | "nextQuestion" | "questionCount" | "exploreLeftMs">;

function lead({ mode, nextQuestion, questionCount, exploreLeftMs }: LeadProps): string {
  switch (mode) {
    case "start": {
      const explore = exploreLeftMs > 0 ? SHARE_TEXT.exploreRunning(formatClock(exploreLeftMs)) : SHARE_TEXT.exploreUp;
      return `${SHARE_TEXT.records} ${explore}`;
    }
    case "resume":
      return `Your recording was interrupted. Share the whole screen again to continue with question ${nextQuestion} of ${questionCount}.`;
    case "interrupted":
      return "Screen sharing stopped. Share the whole screen again to continue with the next question.";
  }
}

function ProblemNotice({ problem }: { readonly problem: ShareProblem | null }) {
  if (problem === null) return null;
  return (
    <p role="alert" className="error">
      {problem.kind === "single_window" ? SHARE_TEXT.singleWindow : problem.message}
    </p>
  );
}

/**
 * On top of the record page until the entire screen is shared, every time the page opens: the
 * share from the permissions check is never reused (it was stopped there), so a new one is needed.
 */
export function ShareScreenModal(props: ShareScreenModalProps) {
  const isRetry = props.problem?.kind === "single_window";
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <h2 id="share-title">{SHARE_TEXT.title}</h2>
        <p className="share-lead">{lead(props)}</p>
        <ProblemNotice problem={props.problem} />
        <div className="modal-footer">
          <button type="button" className="button primary" onClick={props.onShare} disabled={props.isAsking}>
            {isRetry ? SHARE_TEXT.tryAgain : SHARE_TEXT.share}
          </button>
        </div>
      </div>
    </div>
  );
}
