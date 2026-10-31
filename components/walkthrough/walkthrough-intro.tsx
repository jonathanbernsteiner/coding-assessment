import { formatDuration } from "../../lib/walkthrough/timing.ts";

/** The walkthrough intro, with the support contact. */
export const INTRO_TEXT = {
  heading: "The video walkthrough",
  required:
    "Your assessment is only complete with this recording. If something technical stops you from making it, write to",
  howItWorks: "What to expect:",
  steps: (questionCount: number, readDuration: string) => [
    {
      title: "Prepare.",
      text: "Use a single monitor. The recording covers your whole screen and runs without a pause.",
    },
    {
      title: "Look around.",
      text: "The next page shows your submitted code in a browser editor.",
    },
    {
      title: `Answer ${questionCount} questions.`,
      text: `You have ${readDuration} of reading time per question before the answer clock starts. You can go to the next one sooner.`,
    },
    { title: "Finish.", text: "The recording is sent in when the last question ends." },
  ],
} as const;

interface WalkthroughIntroProps {
  /** Read time per question, as configured. */
  readonly readMs: number;
  /** How many questions the challenge asks. */
  readonly questionCount: number;
  /** Whom to contact when recording fails (Settings > Organisation, Candidate contact). */
  readonly contact: string;
}

/** "The video walkthrough": the required notice and the four steps. */
export function WalkthroughIntro({ readMs, questionCount, contact }: WalkthroughIntroProps) {
  return (
    <>
      <h2>{INTRO_TEXT.heading}</h2>
      <p className="required-notice">
        {INTRO_TEXT.required} <a href={`mailto:${contact}`}>{contact}</a>.
      </p>
      <p>{INTRO_TEXT.howItWorks}</p>
      <ol className="steps intro-steps">
        {INTRO_TEXT.steps(questionCount, formatDuration(readMs)).map((step) => (
          <li key={step.title}>
            <p>
              <strong>{step.title}</strong> {step.text}
            </p>
          </li>
        ))}
      </ol>
    </>
  );
}
