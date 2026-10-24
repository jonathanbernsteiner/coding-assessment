import type { InviteEvent, NewInviteEvent } from "../history/events.ts";

/** The candidate history, append only: nothing stored is ever changed or deleted (see stores.ts). */
export interface EventRepository {
  /**
   * Stores the events whose (token, key) is new and skips the rest, so the same fact logged twice is
   * kept once. Returns how many were stored. Throws a ZodError for an event that does not parse.
   */
  append(events: readonly NewInviteEvent[]): Promise<number>;
  /** One invite's events, oldest first. */
  listByToken(token: string): Promise<readonly InviteEvent[]>;
  /** Removes the invite's whole history ("Force delete", the one exception to append only). The hosted store leaves this out: the row cascades. */
  deleteByToken?(token: string): Promise<void>;
}
