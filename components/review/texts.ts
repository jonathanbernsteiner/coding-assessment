/** What the review page says, in one place. */
export const REVIEW_TEXT = {
  submissions: "Submissions",
  tryItOut: "Test runs",
  testRun: (name: string) => `Test run · ${name}.`,
  testRunNote: "Made by the team, so it is left out of all counts.",
  backToTryItOut: "Back to the test runs",
  tabs: { overview: "Summary", prompts: "AI chats", code: "Code", video: "Recording", timeline: "Activity", feedback: "Feedback" },
  tabsLabel: "Review sections",
  summary: "Submission",
  assessment: "Assessment",
  candidate: "Candidate",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  copyFailed: "Copy failed",
  close: "Close",
  previous: "Previous candidate",
  next: "Next candidate",
  position: (position: number, total: number) => `${position} / ${total}`,
  positionLabel: (position: number, total: number) => `Candidate ${position} of ${total}`,
  positionCounted: (total: number, listTotal: number) => `${total} of ${listTotal} can be opened; the others have not started`,
  panelOpen: "Show feedback",
  panelClose: "Hide feedback",
  panelTitle: "Feedback",
  panelEdge: "Resize the feedback panel",
  panelEdgeHint: "Drag to resize, click to close",
  decision: "Decision",
  notesFile: "NOTES.md",
  noNotesFile: "The candidate submitted no NOTES.md.",
  /** The starter ships an empty NOTES.md, so an untouched one is empty, not missing. */
  emptyNotesFile: "The candidate wrote nothing in NOTES.md.",
  /** Before the submit nothing is read yet. */
  notesNotYet: "NOTES.md is read when the candidate submits.",
  /** The panel's Decision before the submit: the server refuses one (lib/decisions/texts.ts), so no live dropdown. */
  decisionNotYet: "A decision can be made once the candidate has submitted.",
  switcher: "Switch candidate",
  switcherEmpty: "No other candidates in this list.",
  switcherSearch: "Search candidates",
  switcherNoMatch: "No candidate matches.",
  download: "Download submission",
  downloadHint: "Zip with the git history",
  loading: "Loading the submission…",
  finalSubmission: "Final submission",
  files: "Files",
  gitLog: "Git log",
  codeEmpty: "The submitted repo holds no files to show.",
  codeNone: "Nothing was collected at submit: the workspace was already gone.",
  codeNotYet: "The code is read when the candidate submits.",
  codeUnreadable: "The submitted files could not be read.",
  notShown: (path: string) => `${path} is not shown here (binary or very large).`,
  contentsOf: (path: string) => `Contents of ${path}`,
  submittedRepo: "Submitted repo",
} as const;

/** The Feedback panel's notes. */
export const NOTE_TEXT = {
  notes: "Notes",
  yourNote: "Your note",
  placeholder: "Write what you noticed…",
  save: "Save note",
  delete: "Delete note",
  undo: "Undo",
  count: (length: string, cap: string) => `${length} / ${cap}`,
  atCap: (cap: string) => `Notes stop at ${cap} characters.`,
  saving: "Saving…",
  edited: "edited",
  earlierVerdict: (label: string) => `Earlier verdict: ${label}`,
  othersEmpty: "No notes from other reviewers yet.",
  notSubmitted: "Notes can be added once the candidate has submitted.",
} as const;

/** What the Video walkthrough tab and its player say. */
export const VIDEO_TEXT = {
  notFinished: "The video walkthrough is not finished yet.",
  cutting: "Cutting the answer clips…",
  /**
   * The walkthrough was sent with no question answered: nothing to cut or play,
   * whether the clips were cut yet or not. Answers without any video say noVideoAtAll in the player instead.
   */
  noAnswers: "No answers were recorded.",
  cutFailed: "The clips could not be cut (see the top of the page).",
  responses: "Responses",
  transcript: "Transcript",
  question: "Q:",
  answer: "A:",
  /** After the start of a long answer: the candidate's words go on. */
  shortened: "…",
  showAll: "Show all",
  showLess: "Show less",
  hideCamera: "Hide camera",
  showCamera: "Show camera",
  speed: "Playback speed",
  player: "Walkthrough video",
  camera: "Camera",
  noVideoAtAll: "No video was stored for this walkthrough.",
  wholeWalkthrough: "Time in the whole walkthrough",
  /** Shown instead of the cutting error: reviewers cannot act on ffmpeg output; the server log keeps it. */
  noVideo: "No video for this part.",
  neverReached: "The candidate never reached this question.",
  /** The answer holds no usable speech: near silence, or nothing the transcriber heard as words. */
  noAnswer: "No answer recorded.",
  /** The recording holds no microphone at all: no sound track, or only digital silence. */
  noMicrophone: "No microphone was recorded for this answer.",
  transcriptionFailed: "No transcript: the transcription run failed (see the top of the page).",
  transcribing: "Transcribing…",
} as const;
