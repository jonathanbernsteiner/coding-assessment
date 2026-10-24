import type { DecisionRecord } from "../decisions/schema.ts";

/** The team's decision per submission, at most one row per invite token: JSON files for local dev, Postgres when hosted. */
export interface DecisionRepository {
  /** The stored decision, or null while it is Pending by default. */
  get(token: string): Promise<DecisionRecord | null>;
  /** Every stored decision, for the submissions list and the dashboard. */
  list(): Promise<readonly DecisionRecord[]>;
  /**
   * Creates the decision (expectedVersion null) or replaces it only while its version still equals
   * expectedVersion (compare and set). False when someone saved first.
   */
  save(record: DecisionRecord, expectedVersion: number | null): Promise<boolean>;
  /** Removes the invite's decision ("Force delete"). The hosted store leaves this out: the invite's row cascades. */
  deleteByToken?(token: string): Promise<void>;
}
