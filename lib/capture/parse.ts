/**
 * Reads the capture script's output (lib/capture/script.ts) into its three streams: the commits
 * after the starter, the files that differ from the starter with their last save, and the terminal
 * commands with their times, secrets masked. A section that says "error" or "off", or is not there
 * at all, becomes a missing stream with its reason. Pure.
 */
import { parseCommitLog } from "../review/commit-log.ts";
import { redactSecrets } from "./redact.ts";
import type { FileEdit, ParsedCapture, ShellCommand, Stream } from "./schema.ts";
import { CAPTURE_MARKER, CAPTURE_SECTIONS, type CaptureSection, SECTION_STATES, type SectionState } from "./script.ts";
import { CAPTURE_MISSING_TEXT } from "./texts.ts";

interface Section {
  readonly state: SectionState;
  readonly lines: readonly string[];
}

const MS_PER_SECOND = 1_000;
/** A command longer than this is cut: a row is one line. */
export const MAX_COMMAND_CHARS = 300;
const ELLIPSIS = "…";
/** bash writes "#<epoch seconds>" before each command when HISTTIMEFORMAT is set. */
const HISTORY_TIME = /^#(\d{9,11})$/;
const EDIT_LINE = /^(\d{9,11})\t(.+)$/;

const isSection = (word: string | undefined): word is CaptureSection => CAPTURE_SECTIONS.some((section) => section === word);
const isState = (word: string | undefined): word is SectionState => SECTION_STATES.some((state) => state === word);
const isoOfSeconds = (seconds: string) => new Date(Number(seconds) * MS_PER_SECOND).toISOString();

/** The sections by name, each with its state and its lines (the marker lines left out). */
export function captureSections(text: string): ReadonlyMap<CaptureSection, Section> {
  const sections = new Map<CaptureSection, Section>();
  let current: CaptureSection | null = null;
  for (const line of text.split("\n")) {
    const [marker, name, state] = line.trim().split(" ");
    if (marker === CAPTURE_MARKER && isSection(name)) {
      current = name;
      sections.set(name, { state: isState(state) ? state : "ok", lines: [] });
      continue;
    }
    const section = current === null ? undefined : sections.get(current);
    if (current !== null && section !== undefined) sections.set(current, { ...section, lines: [...section.lines, line] });
  }
  return sections;
}

function streamOf<T>(section: Section | undefined, missing: string, read: (lines: readonly string[]) => readonly T[]): Stream<T> {
  if (section === undefined || section.state !== "ok") return { missing };
  return { items: read(section.lines) };
}

const editsOf = (lines: readonly string[]): readonly FileEdit[] =>
  lines.flatMap((line) => {
    const match = EDIT_LINE.exec(line);
    return match === null || match[1] === undefined || match[2] === undefined ? [] : [{ path: match[2], at: isoOfSeconds(match[1]) }];
  });

const cut = (text: string) => (text.length <= MAX_COMMAND_CHARS ? text : `${text.slice(0, MAX_COMMAND_CHARS - ELLIPSIS.length)}${ELLIPSIS}`);

interface PendingCommand {
  readonly at: string;
  readonly parts: readonly string[];
}

/**
 * The commands of a bash history written with HISTTIMEFORMAT: a time line, then the command (more
 * lines when it spans several). Lines before the first time line carry no time and are left out.
 */
export function parseShellHistory(lines: readonly string[]): readonly ShellCommand[] {
  const entries = lines.reduce<readonly PendingCommand[]>((done, line) => {
    const time = HISTORY_TIME.exec(line.trim());
    if (time?.[1] !== undefined) return [...done, { at: isoOfSeconds(time[1]), parts: [] }];
    const last = done.at(-1);
    if (last === undefined || line.trim() === "") return done;
    return [...done.slice(0, -1), { ...last, parts: [...last.parts, line.trim()] }];
  }, []);
  return entries.flatMap((entry) => {
    const text = entry.parts.join(" ").trim();
    return text === "" ? [] : [{ at: entry.at, text: cut(redactSecrets(text)) }];
  });
}

/** The three streams of one capture text; the commits are the ones above the starter commit. */
export function parseCapture(text: string): ParsedCapture {
  const sections = captureSections(text);
  return {
    commits: streamOf(sections.get("commits"), CAPTURE_MISSING_TEXT.commitsUnreadable, (lines) => parseCommitLog(lines.join("\n")) ?? []),
    edits: streamOf(sections.get("edits"), CAPTURE_MISSING_TEXT.editsUnreadable, editsOf),
    commands: streamOf(sections.get("history"), CAPTURE_MISSING_TEXT.commandsOff, parseShellHistory),
  };
}
