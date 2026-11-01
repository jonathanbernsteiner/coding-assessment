import { formatDuration, shortestAnswerMs, type WalkthroughTiming } from "../../lib/walkthrough/timing.ts";
import { CountdownRing } from "./countdown-ring.tsx";

/** The panel shown before recording starts. */
export const GET_READY_TEXT = {
  label: "Get ready",
  whatsNext: "Before you start:",
  items: (readDuration: string, shortestAnswer: string) => [
    "Recording begins by itself at the end of this countdown.",
    "The editor on this page holds the code you submitted. Use the time to find the files you want to show.",
    "This panel then shows one question at a time.",
    `Per question: ${readDuration} of reading, then ${shortestAnswer} or more of speaking.`,
  ],
  startNow: "Begin recording",
  waiting: "Recording starts as soon as your screen is shared and your camera and microphone are on.",
} as const;

interface GetReadyPanelProps {
  readonly remainingMs: number;
  readonly timing: WalkthroughTiming;
  /** Explore time is over (or Start was clicked) but the screen, camera or microphone is not there yet. */
  readonly isWaiting: boolean;
  readonly onStartNow: () => void;
}

/** "GET READY": explore time before recording starts by itself. */
export function GetReadyPanel({ remainingMs, timing, isWaiting, onStartNow }: GetReadyPanelProps) {
  const items = GET_READY_TEXT.items(formatDuration(timing.readMs), formatDuration(shortestAnswerMs(timing)));
  return (
    <div className="panel-section">
      <p className="panel-label">{GET_READY_TEXT.label}</p>
      <CountdownRing remainingMs={remainingMs} totalMs={timing.exploreMs} label="Recording starts in" />
      <h3>{GET_READY_TEXT.whatsNext}</h3>
      <ol className="steps whats-next">
        {items.map((item) => (
          <li key={item}>
            <p>{item}</p>
          </li>
        ))}
      </ol>
      <div className="panel-footer">
        {isWaiting ? (
          <p className="muted">{GET_READY_TEXT.waiting}</p>
        ) : (
          <button type="button" className="button primary" onClick={onStartNow}>
            {GET_READY_TEXT.startNow}
          </button>
        )}
      </div>
    </div>
  );
}
