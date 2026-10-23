import type { Invite, InviteStatus } from "../invite/schema.ts";

/**
 * Where invites live. The JSON file store serves local dev; an Upstash Redis store
 * implements the same four methods later (see stores.ts).
 */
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
}

export class InviteExistsError extends Error {
  name = "InviteExistsError";
}
