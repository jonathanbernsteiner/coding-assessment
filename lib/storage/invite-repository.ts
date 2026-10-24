import type { Invite, InviteStatus } from "../invite/schema.ts";

/** Where invites live: JSON files for local dev, Postgres when hosted (see stores.ts). */
export interface InviteRepository {
  findByToken(token: string): Promise<Invite | null>;
  /** Stores a new invite. Throws InviteExistsError when the token is taken. */
  create(invite: Invite): Promise<void>;
  /**
   * Replaces the stored invite only if its version still equals `expectedVersion`
   * (compare and set). Returns false when someone else changed it first.
   * This is what keeps a double click from booting two workspaces.
   */
  save(next: Invite, expectedVersion: number): Promise<boolean>;
  listByStatus(statuses: readonly InviteStatus[]): Promise<readonly Invite[]>;
  /** Every invite stored for this email, exactly as stored (emails are saved trimmed and lower case). */
  listByEmail(email: string): Promise<readonly Invite[]>;
  /** Removes the invite for good (only "Test runs" test runs are). Safe when it is not stored. */
  delete(token: string): Promise<void>;
}

export class InviteExistsError extends Error {
  name = "InviteExistsError";
}
