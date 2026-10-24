import type { Verdict } from "../verdicts/schema.ts";

/** Reviewers' verdicts, one per reviewer and submission: JSON files for local dev, Postgres when hosted. */
export interface VerdictRepository {
  /** One submission's verdicts, oldest first. */
  listByToken(token: string): Promise<readonly Verdict[]>;
  /** Every stored verdict, for the board and the submissions list. */
  list(): Promise<readonly Verdict[]>;
  /**
   * Creates the reviewer's verdict (expectedVersion null) or replaces it only while its version still
   * equals expectedVersion (compare and set). False when someone saved first.
   */
  save(verdict: Verdict, expectedVersion: number | null): Promise<boolean>;
  /** Removes every verdict of an invite ("Force delete"). The hosted store leaves this out: the invite's row cascades. */
  deleteByToken?(token: string): Promise<void>;
}
