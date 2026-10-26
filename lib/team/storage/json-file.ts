import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import { withFileLock } from "../../storage/file-lock.ts";
import { hasErrorCode } from "../../storage/fs-errors.ts";
import { storedEmailChangeSchema, storedEmailCodeSchema, storedLinkSchema, storedLoginChallengeSchema, storedRecoveryCodeSchema, storedSessionSchema, storedTwoFactorSchema, teamMemberSchema } from "../schema.ts";
import { type AttemptStore, type LinkStore, MemberExistsError, type MemberStore, type SessionStore, type TeamStore } from "../store.ts";
import { jsonChallenges, jsonEmailChanges, jsonEmailCodes, jsonTwoFactor } from "./json-file-two-factor.ts";

const TEAM_FILE = "team.json";
const JSON_INDENT = 2;

const attemptSchema = z.object({ keyHash: z.string(), failedAt: z.iso.datetime() });
const teamFileSchema = z.object({
  members: z.array(teamMemberSchema),
  sessions: z.array(storedSessionSchema),
  links: z.array(storedLinkSchema),
  attempts: z.array(attemptSchema),
  twoFactor: z.array(storedTwoFactorSchema).default([]),
  recoveryCodes: z.array(storedRecoveryCodeSchema).default([]),
  challenges: z.array(storedLoginChallengeSchema).default([]),
  emailChanges: z.array(storedEmailChangeSchema).default([]),
  emailCodes: z.array(storedEmailCodeSchema).default([]),
});
export type TeamFile = z.infer<typeof teamFileSchema>;
type Change<T> = (file: TeamFile) => { readonly next: TeamFile; readonly result: T };

const EMPTY: TeamFile = { members: [], sessions: [], links: [], attempts: [], twoFactor: [], recoveryCodes: [], challenges: [], emailChanges: [], emailCodes: [] };

export interface FileAccess {
  read(): Promise<TeamFile>;
  /** Reads, applies `change` and writes its result in place, all under the lock. */
  modify<T>(change: Change<T>): Promise<T>;
  /** modify() for changes that report nothing. */
  replace(next: (file: TeamFile) => TeamFile): Promise<void>;
}

function fileAccess(path: string): FileAccess {
  async function read(): Promise<TeamFile> {
    try {
      return teamFileSchema.parse(JSON.parse(await readFile(path, "utf8")));
    } catch (error: unknown) {
      if (hasErrorCode(error, "ENOENT")) return EMPTY;
      throw new Error(`Team file ${path} is unreadable`, { cause: error });
    }
  }
  async function modify<T>(change: Change<T>): Promise<T> {
    await mkdir(dirname(path), { recursive: true });
    return withFileLock(`${path}.lock`, async () => {
      const { next, result } = change(await read());
      const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(tempPath, `${JSON.stringify(teamFileSchema.parse(next), null, JSON_INDENT)}\n`);
      await rename(tempPath, path);
      return result;
    });
  }
  return { read, modify, replace: (next) => modify((file) => ({ next: next(file), result: undefined })) };
}

function jsonMembers({ read, modify, replace }: FileAccess): MemberStore {
  const exists = (file: TeamFile, id: string) => file.members.some((member) => member.id === id);
  return {
    list: async () => (await read()).members,
    findById: async (id) => (await read()).members.find((member) => member.id === id) ?? null,
    findByEmail: async (email) => (await read()).members.find((member) => member.email === email) ?? null,
    insert: (member) =>
      replace((file) => {
        if (file.members.some(({ email }) => email === member.email)) throw new MemberExistsError(`${member.email} is already on the team`);
        return { ...file, members: [...file.members, member] };
      }),
    update: (id, changes) =>
      modify((file) => {
        if (changes.email !== undefined && file.members.some((member) => member.id !== id && member.email === changes.email)) throw new MemberExistsError(`${changes.email} is already on the team`);
        return { next: { ...file, members: file.members.map((member) => (member.id === id ? { ...member, ...changes } : member)) }, result: exists(file, id) };
      }),
    remove: (id) =>
      modify((file) => ({
        next: {
          ...file,
          members: file.members.filter((member) => member.id !== id),
          sessions: file.sessions.filter(({ memberId }) => memberId !== id),
          links: file.links.filter(({ memberId }) => memberId !== id),
          twoFactor: file.twoFactor.filter(({ memberId }) => memberId !== id),
          recoveryCodes: file.recoveryCodes.filter(({ memberId }) => memberId !== id),
          challenges: file.challenges.filter(({ memberId }) => memberId !== id),
          emailChanges: file.emailChanges.filter(({ memberId }) => memberId !== id),
          emailCodes: file.emailCodes.filter(({ memberId }) => memberId !== id),
        },
        result: exists(file, id),
      })),
  };
}

function jsonSessions({ read, replace }: FileAccess): SessionStore {
  const keep = (wanted: (session: TeamFile["sessions"][number]) => boolean) => replace((file) => ({ ...file, sessions: file.sessions.filter(wanted) }));
  return {
    insert: (session) => replace((file) => ({ ...file, sessions: [...file.sessions, session] })),
    find: async (tokenHash) => (await read()).sessions.find((session) => session.tokenHash === tokenHash) ?? null,
    remove: (tokenHash) => keep((session) => session.tokenHash !== tokenHash),
    removeAllOf: (memberId) => keep((session) => session.memberId !== memberId),
    removeExpired: (now) => keep(({ expiresAt }) => new Date(expiresAt) > now),
    touch: (tokenHash, at) => replace((file) => ({ ...file, sessions: file.sessions.map((session) => (session.tokenHash === tokenHash ? { ...session, lastSeenAt: at.toISOString() } : session)) })),
  };
}

function jsonLinks({ read, modify, replace }: FileAccess): LinkStore {
  return {
    replace: (link) =>
      replace((file) => {
        const kept = file.links.filter(({ memberId, usedAt }) => memberId !== link.memberId || usedAt !== null);
        return { ...file, links: [...kept, link] };
      }),
    find: async (tokenHash) => (await read()).links.find((link) => link.tokenHash === tokenHash) ?? null,
    consume: (tokenHash, now) =>
      modify((file) => {
        const link = file.links.find((candidate) => candidate.tokenHash === tokenHash);
        if (link === undefined || link.usedAt !== null || new Date(link.expiresAt) <= now) return { next: file, result: null };
        const used = { ...link, usedAt: now.toISOString() };
        return { next: { ...file, links: file.links.map((candidate) => (candidate === link ? used : candidate)) }, result: used };
      }),
    removeOpenOf: (memberId) => replace((file) => ({ ...file, links: file.links.filter((link) => link.memberId !== memberId || link.usedAt !== null) })),
    latestOf: async (memberId) => (await read()).links.filter((link) => link.memberId === memberId && link.usedAt === null).toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null,
  };
}

function jsonAttempts({ read, modify, replace }: FileAccess): AttemptStore {
  const keep = (wanted: (attempt: TeamFile["attempts"][number]) => boolean) => replace((file) => ({ ...file, attempts: file.attempts.filter(wanted) }));
  return {
    record: (keyHash, at) => replace((file) => ({ ...file, attempts: [...file.attempts, { keyHash, failedAt: at.toISOString() }] })),
    countSince: async (keyHash, since) => (await read()).attempts.filter((attempt) => attempt.keyHash === keyHash && new Date(attempt.failedAt) >= since).length,
    clear: (keyHash) => keep((attempt) => attempt.keyHash !== keyHash),
    removeBefore: (cutoff) => keep(({ failedAt }) => new Date(failedAt) >= cutoff),
    recordAndCount: (entries, at, pruneBefore) =>
      modify((file) => {
        const added = entries.map(({ keyHash }) => ({ keyHash, failedAt: at.toISOString() }));
        const attempts = [...file.attempts, ...added].filter(({ failedAt }) => new Date(failedAt) >= pruneBefore);
        const counts = entries.map(({ keyHash, since }) => attempts.filter((attempt) => attempt.keyHash === keyHash && new Date(attempt.failedAt) >= since).length);
        return { next: { ...file, attempts }, result: counts };
      }),
    removeAt: (keyHash, at) =>
      replace((file) => {
        const index = file.attempts.findIndex((attempt) => attempt.keyHash === keyHash && attempt.failedAt === at.toISOString());
        return index < 0 ? file : { ...file, attempts: file.attempts.filter((_, i) => i !== index) };
      }),
  };
}

/** Local dev and test store: the whole team in `<dataDir>/team.json`; every change holds a lock file. */
export function createJsonFileTeamStore(dataDir: string): TeamStore {
  const access = fileAccess(join(dataDir, TEAM_FILE));
  return { members: jsonMembers(access), sessions: jsonSessions(access), links: jsonLinks(access), attempts: jsonAttempts(access), twoFactor: jsonTwoFactor(access), challenges: jsonChallenges(access), emailChanges: jsonEmailChanges(access), emailCodes: jsonEmailCodes(access) };
}
