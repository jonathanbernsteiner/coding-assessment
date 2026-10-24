import type { Challenge } from "./schema.ts";

/** Challenge records, one per registered id: JSON files for local dev, the `challenges` table when hosted. */
export interface ChallengeRepository {
  /** The stored record; null while the id was never seeded. */
  get(id: string): Promise<Challenge | null>;
  /** Every stored record, in no particular order. */
  list(): Promise<readonly Challenge[]>;
  /**
   * Creates the record (expectedVersion null) or replaces it only while its version still equals
   * expectedVersion (compare and set). False when someone saved first, or the record already exists.
   */
  save(challenge: Challenge, expectedVersion: number | null): Promise<boolean>;
}
