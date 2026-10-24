import type { SubmittedFile } from "./files.ts";

/** The candidate's notes at the repo root. */
export const NOTES_PATH = "NOTES.md";

export const NOTES_PROBLEMS = {
  missing: "No NOTES.md was submitted.",
  empty: "NOTES.md is empty.",
} as const;

/** What the record page says about NOTES.md under the code: missing, empty (whitespace only), or nothing. Pure. */
export function notesProblem(files: readonly SubmittedFile[]): string | null {
  const notes = files.find((file) => file.path === NOTES_PATH);
  if (notes === undefined) return NOTES_PROBLEMS.missing;
  return notes.content !== null && notes.content.trim() === "" ? NOTES_PROBLEMS.empty : null;
}
