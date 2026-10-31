import type { Ref } from "react";
import { COMPANY } from "../lib/assessment.ts";
import { retentionSentence } from "../lib/settings/texts.ts";
import { CloseIcon } from "./icons.tsx";

interface RecordingDialogProps {
  readonly ref: Ref<HTMLDialogElement>;
  /** Settings > Organisation's retention: months, or null when recordings are kept. */
  readonly retentionMonths: number | null;
}

/** The dialog behind the consent link: its title and subtitle, our items. */
const RECORDING_DIALOG_TEXT = {
  title: "What we record while you work",
  subtitle: `The workspace is a remote container run by ${COMPANY}. Nothing on your own computer is read.`,
  close: "Close",
  /**
   * Commands are kept, keystrokes are not: said so it does not read as a contradiction.
   */
  notRecorded:
    "Not recorded: what you type in the editor, keystroke by keystroke, and your screen, camera or microphone while you work in the workspace. Your AI tools run under your own accounts; AI tools you use outside the workspace are not recorded. The workspace is shut down when you submit.",
} as const;

const recordedRows = (retentionMonths: number | null) => [
  { area: "Work", what: "The files in your repo, including NOTES.md, saved when you submit. While you work, the team sees which files changed and when." },
  { area: "Git history", what: "Your commits (git log and the repo's .git folder), saved when you submit. While you work, the team sees each commit as you make it." },
  {
    area: "Commands",
    what: "The commands you run in the workspace's terminals and when (the shell history), seen while you work and saved when you submit. Values that look like keys or passwords are masked.",
  },
  { area: "Timing", what: "When your workspace started and when you submitted." },
  {
    area: "AI use",
    what: "Your conversations with the AI coding tools inside the workspace (Claude Code, Codex, Copilot, Aider): your prompts and their replies, read from the chat history the tools save, while you work and when you submit.",
  },
  {
    area: "Walkthrough video",
    what: `After you submit: your entire screen, your camera and your microphone, in one take while you answer the questions. ${retentionSentence(retentionMonths)}`,
  },
];

/**
 * The details behind the consent checkbox: title and subtitle, each item
 * a box with its heading over its text in a scroll area, × at the top right; what we record today.
 */
export function RecordingDialog({ ref, retentionMonths }: RecordingDialogProps) {
  return (
    <dialog ref={ref} className="record-dialog" aria-labelledby="recording-title" aria-describedby="recording-subtitle">
      <div className="dialog-body">
        <header className="record-dialog-head">
          <div>
            <h2 id="recording-title">{RECORDING_DIALOG_TEXT.title}</h2>
            <p id="recording-subtitle" className="muted">{RECORDING_DIALOG_TEXT.subtitle}</p>
          </div>
          <form method="dialog">
            <button className="icon-button" type="submit" aria-label={RECORDING_DIALOG_TEXT.close} title={RECORDING_DIALOG_TEXT.close}>
              <CloseIcon />
            </button>
          </form>
        </header>
        <ul className="record-boxes">
          {recordedRows(retentionMonths).map(({ area, what }) => (
            <li key={area} className="record-box">
              <h3>{area}</h3>
              <p>{what}</p>
            </li>
          ))}
          <li className="record-box record-box-not">
            <p className="muted">{RECORDING_DIALOG_TEXT.notRecorded}</p>
          </li>
        </ul>
      </div>
    </dialog>
  );
}
