"use client";

import { useState } from "react";
import { answerMsOf, canGoBack, phaseRemainingMs, type Run } from "../../lib/walkthrough/sequence.ts";
import type { WalkthroughTiming } from "../../lib/walkthrough/timing.ts";
import { CountdownRing } from "./countdown-ring.tsx";
import { LinkedText } from "./linked-text.tsx";
import { MoveOnConfirm } from "./move-on-confirm.tsx";

type ActiveRun = Exclude<Run, { stage: "finished" }>;

export interface QuestionActions {
  readonly onNext: () => void;
  readonly onPrevious: () => void;
  readonly onStartAnswering: () => void;
}

interface QuestionPanelProps extends QuestionActions {
  readonly run: Run;
  readonly clockMs: number;
  readonly timing: WalkthroughTiming;
  /** The challenge's question texts, in order. */
  readonly questions: readonly string[];
}

const PHASE_TEXT = {
  reading: "Reading time. Your answer is not being timed yet.",
  answering: "Your answer time is running.",
} as const;

/** One visit of a question: a new one starts each time it comes on screen. */
const visitKey = (run: ActiveRun) => `${run.index}@${run.shownAtMs}`;

interface ButtonsProps extends QuestionActions {
  readonly run: ActiveRun;
  readonly isLast: boolean;
  readonly remainingMs: number;
  readonly onAskMoveOn: () => void;
}

/** Previous in both phases; Start answering while reading; Next › (Finish recording on the last) while answering. */
function QuestionButtons({ run, isLast, remainingMs, onPrevious, onStartAnswering, onNext, onAskMoveOn }: ButtonsProps) {
  // Moving on early asks first; the last question finishes right away, and nothing is lost at 0:00.
  const next = isLast || remainingMs === 0 ? onNext : onAskMoveOn;
  return (
    <div className="button-row question-actions panel-footer">
      <button type="button" className="button" onClick={onPrevious} disabled={!canGoBack(run)}>Previous</button>
      {run.stage === "reading" ? (
        <button type="button" className="button primary" onClick={onStartAnswering}>Start answering</button>
      ) : (
        <button type="button" className="button primary" onClick={next}>{isLast ? "Finish recording" : "Next ›"}</button>
      )}
    </div>
  );
}

function ActiveQuestion({ run, clockMs, timing, questions, ...actions }: QuestionPanelProps & { readonly run: ActiveRun }) {
  const [confirmFor, setConfirmFor] = useState<string | null>(null);
  const question = questions[run.index];
  if (question === undefined) return null;
  const isReading = run.stage === "reading";
  const remainingMs = phaseRemainingMs(run, clockMs, timing);
  // The dialog belongs to the answer it was opened on: it goes away when that answer leaves the screen.
  const isConfirming = !isReading && confirmFor === visitKey(run);

  return (
    <div className="panel-section">
      <p className="panel-label">Questions</p>
      <CountdownRing
        remainingMs={remainingMs}
        totalMs={isReading ? timing.readMs : answerMsOf(timing, run.index)}
        label={isReading ? "Time to read" : "Time left to answer"}
      />
      <p className="phase-label">{PHASE_TEXT[run.stage]}</p>
      <div className="question-card">
        <p className="question-index">Question {run.index + 1} of {questions.length}</p>
        <p className="question-text">
          <LinkedText text={question} />
        </p>
      </div>
      <QuestionButtons
        run={run}
        isLast={run.index === questions.length - 1}
        remainingMs={remainingMs}
        {...actions}
        onAskMoveOn={() => setConfirmFor(visitKey(run))}
      />
      {isConfirming ? (
        <MoveOnConfirm
          remainingMs={remainingMs}
          onKeepAnswering={() => setConfirmFor(null)}
          onNext={() => {
            setConfirmFor(null);
            actions.onNext();
          }}
        />
      ) : null}
    </div>
  );
}

/** The QUESTIONS panel: one question at a time, read it, answer it, go back or move on. */
export function QuestionPanel(props: QuestionPanelProps) {
  const { run } = props;
  if (run.stage === "finished") return null;
  return <ActiveQuestion {...props} run={run} />;
}
