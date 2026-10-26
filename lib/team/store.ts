/** Where the team lives: local JSON for dev and tests, Postgres when hosted (supabase/migrations). */
import type { MemberChanges, StoredEmailChange, StoredEmailCode, StoredLink, StoredLoginChallenge, StoredSession, StoredTwoFactor, TeamMember } from "./schema.ts";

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
  /**
   * The session with its member in one read, when the store can join them; null when there is no such
   * session. `hasTwoFactor`, when the store reads it in the same go: the member's two-factor is on.
   */
  findWithMember?(tokenHash: string): Promise<{ readonly session: StoredSession; readonly member: TeamMember; readonly hasTwoFactor?: boolean } | null>;
  remove(tokenHash: string): Promise<void>;
  removeAllOf(memberId: string): Promise<void>;
  removeExpired(now: Date): Promise<void>;
  /** Notes a request on the session (the inactivity timeout). */
  touch(tokenHash: string, at: Date): Promise<void>;
}

export interface LinkStore {
  /** Stores the link and drops the member's other unused links: only the newest one works. */
  replace(link: StoredLink): Promise<void>;
  find(tokenHash: string): Promise<StoredLink | null>;
  /** Marks the link used if it is unused and unexpired, in one atomic step. Null when it was not. */
  consume(tokenHash: string, now: Date): Promise<StoredLink | null>;
  /** The member's unused link, the newest one; null when none is open (the pending invitations' sent date). */
  latestOf(memberId: string): Promise<StoredLink | null>;
  /** Drops the member's unused links: none of them works any more. */
  removeOpenOf(memberId: string): Promise<void>;
}

/** Failed logins per key (an email or an address, both hashed), for the rate limit; also password reset requests, under keys of their own. */
export interface AttemptStore {
  record(keyHash: string, at: Date): Promise<void>;
  countSince(keyHash: string, since: Date): Promise<number>;
  clear(keyHash: string): Promise<void>;
  removeBefore(cutoff: Date): Promise<void>;
  /** Takes back one recorded try (a successful one) of this key at this time. */
  removeAt(keyHash: string, at: Date): Promise<void>;
  /** Records one try under each key, drops tries older than `pruneBefore`, and counts each key since its own time; in one step where the store can. */
  recordAndCount?(entries: readonly { readonly keyHash: string; readonly since: Date }[], at: Date, pruneBefore: Date): Promise<readonly number[]>;
}

/** Two-factor apps and recovery codes (lib/team/two-factor.ts). Removing a member removes theirs. */
export interface TwoFactorStore {
  find(memberId: string): Promise<StoredTwoFactor | null>;
  /** Starts enrolment, replacing an unfinished one. False when two-factor is already on. */
  begin(record: StoredTwoFactor): Promise<boolean>;
  /** Turns an unfinished enrolment on with these recovery codes (SHA-256). False when there was none. */
  enable(memberId: string, at: Date, codeHashes: readonly string[]): Promise<boolean>;
  /** Accepts a code's step once, in one atomic step: false when this step or a later one was used already. */
  useStep(memberId: string, step: number): Promise<boolean>;
  /** Two-factor off: the record and the recovery codes go. */
  remove(memberId: string): Promise<void>;
  /** The members who have two-factor on (the Team page). */
  listEnabled(): Promise<readonly string[]>;
  replaceRecoveryCodes(memberId: string, codeHashes: readonly string[]): Promise<void>;
  /** Uses one of the member's unused codes, atomically. False when there is no such unused code. */
  useRecoveryCode(memberId: string, codeHash: string, at: Date): Promise<boolean>;
  countRecoveryCodes(memberId: string): Promise<number>;
}

/** Logins waiting for the two-factor code; short lived. */
export interface LoginChallengeStore {
  insert(challenge: StoredLoginChallenge): Promise<void>;
  find(tokenHash: string): Promise<StoredLoginChallenge | null>;
  /** Removes it and hands it back if it was there and unexpired, in one atomic step. */
  consume(tokenHash: string, now: Date): Promise<StoredLoginChallenge | null>;
  removeAllOf(memberId: string): Promise<void>;
  removeExpired(now: Date): Promise<void>;
}

/** Login email changes waiting for the new address to confirm; only a member's newest one works. */
export interface EmailChangeStore {
  /** Stores the change and drops the member's older ones. */
  replace(change: StoredEmailChange): Promise<void>;
  /** Removes it and hands it back if it was there and unexpired, in one atomic step. */
  consume(tokenHash: string, now: Date): Promise<StoredEmailChange | null>;
  find(tokenHash: string): Promise<StoredEmailChange | null>;
  removeAllOf(memberId: string): Promise<void>;
}

/** Login codes sent by email, the backup to the authenticator app; a member's newest code replaces the older one. */
export interface EmailCodeStore {
  put(code: StoredEmailCode): Promise<void>;
  /** Removes the member's code and answers true if it was this one and unexpired, in one atomic step. */
  consume(memberId: string, codeHash: string, now: Date): Promise<boolean>;
  remove(memberId: string): Promise<void>;
}

export interface TeamStore {
  readonly members: MemberStore;
  readonly sessions: SessionStore;
  readonly links: LinkStore;
  readonly attempts: AttemptStore;
  readonly twoFactor: TwoFactorStore;
  readonly challenges: LoginChallengeStore;
  readonly emailChanges: EmailChangeStore;
  readonly emailCodes: EmailCodeStore;
}

export class MemberExistsError extends Error {
  name = "MemberExistsError";
}
