/** The table's column classes, in a plain module: the server table and the client rows both read them (a "use client" module's constants reach a server component only as references). */

/** Columns a phone leaves out, so name, status and decision fit without scrolling. */
export const OPTIONAL = "submissions-optional";
/** The Role column, the first to go as the window narrows. */
export const ROLE_COLUMN = "submissions-role";
/** Columns a laptop sized window leaves out as well, so the row menu stays in view: Reviewers, while Assessment stays. */
export const WIDE_ONLY = "submissions-wide";
/** Columns a tablet leaves out too, so the Decision dropdown and the "…" never overlap: Assessment and Submitted. */
export const MID_HIDDEN = "submissions-mid";
