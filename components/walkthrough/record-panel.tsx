"use client";

import type { WalkthroughTiming } from "../../lib/walkthrough/timing.ts";
import { QUESTIONS_PANEL_ID } from "./column-divider.tsx";
import { GetReadyPanel } from "./get-ready-panel.tsx";
import { QuestionPanel } from "./question-panel.tsx";
import { UploadStatus } from "./upload-status.tsx";
import type { WalkthroughSession } from "./use-walkthrough-session.ts";

interface RecordPanelProps {
  readonly session: WalkthroughSession;
  readonly timing: WalkthroughTiming;
  readonly questions: readonly string[];
  readonly isResume: boolean;
  readonly exploreLeftMs: number;
  readonly isWaitingForDevices: boolean;
  /** 1 based, for the resume line. */
  readonly nextQuestion: number;
  readonly onStartNow: () => void;
}

function StageContent(props: RecordPanelProps) {
  const { session, timing } = props;
  switch (session.stage) {
    case "idle":
      if (props.isResume) {
        return <p>Your walkthrough continues with question {props.nextQuestion} of {props.questions.length} once your screen is shared.</p>;
      }
      return (
        <GetReadyPanel
          remainingMs={props.exploreLeftMs}
          timing={timing}
          isWaiting={props.isWaitingForDevices}
          onStartNow={props.onStartNow}
        />
      );
    case "starting":
      return <p>Starting your recording…</p>;
    case "recording":
      return session.run === null ? null : (
        <QuestionPanel
          run={session.run}
          clockMs={session.clockMs}
          timing={timing}
          questions={props.questions}
          onNext={() => session.controller.moveOn()}
          onPrevious={() => session.controller.goBack()}
          onStartAnswering={() => session.controller.startAnswering()}
        />
      );
    case "interrupted":
      return <p>Recording paused. Share the whole screen again to continue with the next question.</p>;
    case "finishing":
      // The record room shows the done view by then (FinishingView).
      return null;
    case "failed":
      return (
        <div role="alert" className="error">
          <p>{session.failure}</p>
          <button type="button" className="button" onClick={() => window.location.reload()}>Reload page</button>
        </div>
      );
  }
}

/** The right column of the record page; an upload problem shows at its top, above the question. */
export function RecordPanel(props: RecordPanelProps) {
  const { session } = props;
  return (
    <aside id={QUESTIONS_PANEL_ID} className="record-panel" aria-live="polite">
      <UploadStatus uploads={session.uploads} sends={session.sends} onRetry={() => session.controller.retryNow()} />
      <StageContent {...props} />
    </aside>
  );
}
