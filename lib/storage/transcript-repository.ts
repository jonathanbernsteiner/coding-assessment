import type { TranscriptRecord } from "../transcription/record.ts";

/**
 * Where walkthrough transcripts live, one record per invite. The JSON file store serves local
 * dev; a Redis or Postgres store implements the same methods later (see stores.ts).
 */
export interface TranscriptRepository {
  get(token: string): Promise<TranscriptRecord | null>;
  /** Every stored record, in no particular order. */
  list(): Promise<readonly TranscriptRecord[]>;
  /**
   * Stores `next` if `canReplace` agrees with what is stored now (null: nothing yet), in one
   * atomic step. Returns false when it did not write. This is what keeps two triggers from
   * transcribing the same walkthrough twice.
   */
  claim(next: TranscriptRecord, canReplace: (current: TranscriptRecord | null) => boolean): Promise<boolean>;
  /** Saves a run's progress or outcome only while that run still owns the record (same runId). */
  finish(next: TranscriptRecord): Promise<boolean>;
  /** Removes the invite's record. Safe when there is none. */
  delete(token: string): Promise<void>;
}
