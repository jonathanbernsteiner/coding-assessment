/** Where the team lives: local JSON for dev and tests, Postgres when hosted (supabase/migrations). */
import type { MemberChanges, StoredLink, StoredSession, TeamMember } from "./schema.ts";

export interface MemberStore {
  /** Oldest first. */
  list(): Promise<readonly TeamMember[]>;
  findById(id: string): Promise<TeamMember | null>;
  /** The email as stored: trimmed and lower case. */
  findByEmail(email: string): Promise<TeamMember | null>;
  /** Throws MemberExistsError when the email is taken. */
  insert(member: TeamMember): Promise<void>;
  /** False when no such member exists. Throws MemberExistsError when a new email is taken. */
  update(id: string, changes: MemberChanges): Promise<boolean>;
  /** Also removes the member's sessions and links. False when no such member exists. */
  remove(id: string): Promise<boolean>;
}

export interface SessionStore {
  insert(session: StoredSession): Promise<void>;
  find(tokenHash: string): Promise<StoredSession | null>;
  /** The session with its member in one read, when the store can join them; null when there is no such session. */
  findWithMember?(tokenHash: string): Promise<{ readonly session: StoredSession; readonly member: TeamMember } | null>;
  remove(tokenHash: string): Promise<void>;
  removeAllOf(memberId: string): Promise<void>;
  removeExpired(now: Date): Promise<void>;
}

export interface LinkStore {
  /** Stores the link and drops the member's other unused links: only the newest one works. */
  replace(link: StoredLink): Promise<void>;
  find(tokenHash: string): Promise<StoredLink | null>;
  /** Marks the link used if it is unused and unexpired, in one atomic step. Null when it was not. */
  consume(tokenHash: string, now: Date): Promise<StoredLink | null>;
  /** The member's unused link, the newest one; null when none is open (the pending invitations' sent date). */
  latestOf(memberId: string): Promise<StoredLink | null>;
}

/** Failed logins per key (an email or an address, both hashed), for the rate limit. */
export interface AttemptStore {
  record(keyHash: string, at: Date): Promise<void>;
  countSince(keyHash: string, since: Date): Promise<number>;
  clear(keyHash: string): Promise<void>;
  removeBefore(cutoff: Date): Promise<void>;
}

export interface TeamStore {
  readonly members: MemberStore;
  readonly sessions: SessionStore;
  readonly links: LinkStore;
  readonly attempts: AttemptStore;
}

export class MemberExistsError extends Error {
  name = "MemberExistsError";
}
