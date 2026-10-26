/** What the submitted repo reader says when the stored archive cannot be opened. Shown on the review page and in the log. */
export const ARCHIVE_TEXT = {
  shapes: {
    gzip: "a gzip file",
    tar: "a tar archive",
    zip: "a zip archive",
    empty: "an empty file",
    json: "a JSON document (a storage error body, not an archive)",
  },
  text: (sample: string) => `a text starting with "${sample}", not an archive`,
  unknown: (bytes: string) => `unknown bytes (${bytes}…), not an archive`,
  tooManyLayers: "a gzip file nested more than three times",
  /** Unpacked it holds more than the server ever unpacks (lib/submission/limits.ts). */
  tooLarge: (megabytes: number) => `larger than ${megabytes} MB unpacked, more than the review opens`,
  /** The invite points at an archive the store no longer holds. */
  missing: "The stored archive is missing from storage.",
  notArchive: (what: string) => `The stored archive is ${what}.`,
  damaged: (problem: string) => `The stored archive is damaged: ${problem}.`,
} as const;
