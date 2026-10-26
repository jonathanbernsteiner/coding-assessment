/**
 * How much of what a candidate's workspace holds the server ever reads, unpacks or parses: a 10 GB file in the repo, a gzip bomb in place of the archive or a session
 * log of millions of lines must not freeze or crash the server. The pack scripts in the workspace
 * leave out what is too big and say so in a note inside the archive; the server caps every read and
 * every unpack again, since the candidate can change files after the scripts ran. Pure constants.
 */
const KIB = 1024;
const MIB = 1024 * KIB;

/** The repo tar (unpacked, before gzip) the pack script lets through. */
export const MAX_REPO_TAR_BYTES = 50 * MIB;
/** Per-file limits the repo pack tries in turn until the tar fits: larger files are left out and named. */
export const REPO_FILE_LIMITS = [10 * MIB, 1 * MIB, 100 * KIB] as const;
/** One AI tool's session file: a larger one is left out of the sessions archive and named. */
export const MAX_AI_LOG_BYTES = 10 * MIB;
/** All session files together, unpacked. */
export const MAX_AI_SESSIONS_TAR_BYTES = 50 * MIB;
/** Per-file limits the sessions pack tries in turn until the tar fits. */
export const AI_LOG_LIMITS = [MAX_AI_LOG_BYTES, 1 * MIB] as const;
/**
 * The most the server unpacks from any stored archive, and the most it reads of one out of a
 * sandbox. Above what the pack scripts let through (the tar headers and the note), so every
 * archive they packed opens; a larger one was not packed by them.
 */
export const MAX_UNPACKED_ARCHIVE_BYTES = 64 * MIB;
/** NOTES.md is read up to this; the rest is cut. */
export const MAX_NOTES_BYTES = 1 * MIB;
/** Commits a git log lists at most (`git log -n`). */
export const MAX_LOG_COMMITS = 500;
/** Bytes a git log prints at most (a commit can touch a million files, a subject can be a megabyte). */
export const MAX_LOG_BYTES = 2 * MIB;
/** Bytes of the shell history Live activity reads at most (`tail -c`), before the line limit. */
export const MAX_HISTORY_BYTES = 512 * KIB;
/** The note inside an archive naming what the pack left out. */
export const SKIPPED_NOTE_NAME = "SKIPPED-FILES.txt";
/** Paths a note lists at most. */
export const MAX_SKIPPED_LISTED = 1_000;
