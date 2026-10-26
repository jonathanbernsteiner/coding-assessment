/**
 * The Submissions table as CSV ("…" › Export CSV): one line per row the filters let through, in the
 * table's order, without grades. Pure.
 */
import { DECISION_LABELS } from "../decisions/texts.ts";
import type { SubmissionListRow } from "./row.ts";

/** Every time column says its zone. */
export const CSV_COLUMNS = ["Name", "Email", "Role", "Assessment", "Source", "Status", "Invited (UTC)", "Deadline (UTC)", "Submitted (UTC)", "Session minutes", "Decision", "Reviewers", "Review link"] as const;

const MINUTE_MS = 60_000;
/** A spreadsheet runs a cell that starts with one of these as a formula: a candidate's name must never do that. */
const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;
/** Excel reads the file as UTF-8 only with the byte order mark (umlauts in names). */
const BYTE_ORDER_MARK = "﻿";
const LINE_END = "\r\n";

/** One cell: formulas defused with a leading apostrophe, quotes doubled, the cell quoted when it holds a comma, a quote or a line break. */
export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** The status as the chip says it, with the detail word after it: "Review pending (video missing)". */
/** What the chip says, as on the page. */
const statusOf = (row: SubmissionListRow) => row.status.label;

function lineOf(row: SubmissionListRow, origin: string): readonly string[] {
  return [
    row.name,
    row.email,
    row.roleTitle,
    row.challengeTitle,
    row.source,
    statusOf(row),
    row.invitedAt,
    row.deadline,
    row.submittedAt ?? "",
    row.timeUsedMs === null ? "" : String(Math.round(row.timeUsedMs / MINUTE_MS)),
    row.hasSubmission ? DECISION_LABELS[row.decision] : "",
    row.reviewers.map((reviewer) => reviewer.name).join(", "),
    row.reviewHref === null ? "" : `${origin}${row.reviewHref}`,
  ];
}

/** The header and one line per row; times as ISO dates in UTC, so a spreadsheet can sort them; the review link absolute on `origin`. */
export function submissionsCsv(rows: readonly SubmissionListRow[], origin: string): string {
  const lines = [CSV_COLUMNS, ...rows.map((row) => lineOf(row, origin))].map((cells) => cells.map(csvCell).join(","));
  return `${BYTE_ORDER_MARK}${lines.join(LINE_END)}${LINE_END}`;
}

/** "submissions-2026-10-25.csv", the day in UTC. */
export const csvFileName = (now: Date) => `submissions-${now.toISOString().slice(0, 10)}.csv`;
