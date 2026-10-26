/**
 * Live activity: what a candidate does in the
 * workspace as one stream of dated events, read from the running sandbox on demand or, after the submit,
 * from what was stored. The contract between the readers (lib/capture/load.ts), the route
 * (app/r/[reviewId]/capture) and the panel (components/capture). Pure types and constants.
 */
import type { SessionCommit } from "../review/commit-log.ts";

/** The filter chips after "All", in this order. */
export const CAPTURE_KINDS = ["prompt", "commit", "command", "edit", "ai_write"] as const;
export type CaptureKind = (typeof CAPTURE_KINDS)[number];
/** The stream each kind of row is read from (AI writes come with the AI prompts). */
export const STREAM_OF_KIND: Readonly<Record<CaptureKind, CaptureStream>> = { prompt: "prompts", commit: "commits", command: "commands", edit: "edits", ai_write: "prompts" };
export type CaptureFilter = "all" | CaptureKind;

/** What a stream is read from; a missing one gets an honesty line instead of a silent zero. */
export const CAPTURE_STREAMS = ["commits", "prompts", "commands", "edits"] as const;
export type CaptureStream = (typeof CAPTURE_STREAMS)[number];

/** A stream as read: its items, or why there are none to read (not the same as "none happened"). */
export type Stream<T> = { readonly items: readonly T[] } | { readonly missing: string };

/** A file that differs from the starter, at its last save. */
export interface FileEdit {
  readonly path: string;
  readonly at: string;
}

/** One command typed into a workspace terminal, from the shell history, secrets masked. */
export interface ShellCommand {
  readonly at: string;
  readonly text: string;
}

/** What the sandbox capture script yields, parsed (lib/capture/parse.ts). */
export interface ParsedCapture {
  readonly commits: Stream<SessionCommit>;
  readonly edits: Stream<FileEdit>;
  readonly commands: Stream<ShellCommand>;
}

/** One row of Recent activity. */
export interface CaptureEvent {
  readonly key: string;
  readonly kind: CaptureKind;
  readonly at: string;
  readonly title: string;
  readonly detail: string | null;
}

/** Shades of an hour cell: 0 none, then 1 to 4 relative to the busiest hour. */
export const MAX_LEVEL = 4;
export const HOURS_PER_DAY = 24;

/** One row of the activity map: a day in PT with its 24 hour cells and its totals. */
export interface CaptureDay {
  /** "2026-10-25" in PT. */
  readonly key: string;
  /** "Sun, Oct 25" */
  readonly label: string;
  /** Events per hour, 0 to 23 PT. */
  readonly counts: readonly number[];
  /** The shade of each hour, 0 to MAX_LEVEL. */
  readonly levels: readonly number[];
  /** Hours with any activity. */
  readonly hours: number;
  readonly commits: number;
  readonly prompts: number;
  /** Edit events: files saved that day. */
  readonly edits: number;
}

export interface MissingStream {
  readonly stream: CaptureStream;
  readonly reason: string;
}

export type CaptureSource = "live" | "stored";

export interface CaptureView {
  readonly source: CaptureSource;
  /** When the workspace was read, or when the work was submitted. */
  readonly readAt: string;
  readonly days: readonly CaptureDay[];
  /** Newest first, at most MAX_SENT_EVENTS. */
  readonly events: readonly CaptureEvent[];
  /** Rows per kind over every event (not only the ones sent). */
  readonly counts: Readonly<Record<CaptureKind, number>>;
  readonly missing: readonly MissingStream[];
}

/** The route's answer: a view, or why there is none right now (a reset, a gone workspace). */
/** `isFinal`: nothing will ever change (a withdrawn candidate's stopped workspace), so the panel stops asking. */
export type CaptureAnswer = { readonly status: "ok"; readonly view: CaptureView } | { readonly status: "unavailable"; readonly message: string; readonly isFinal?: boolean };

/** Rows the route sends; a session of five hours stays far below it. */
export const MAX_SENT_EVENTS = 400;
