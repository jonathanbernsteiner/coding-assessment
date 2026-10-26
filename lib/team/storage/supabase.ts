import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createServiceClient, isUniqueViolation, supabaseError, type SupabaseOptions } from "../../storage/supabase/client.ts";
import { failIf, rowOf, rowsOf } from "./supabase-rows.ts";
import { supabaseChallenges, supabaseEmailChanges, supabaseEmailCodes, supabaseTwoFactor } from "./supabase-two-factor.ts";
import { type MemberChanges, storedLinkSchema, storedSessionSchema, teamMemberSchema, type TeamMember } from "../schema.ts";
import { type AttemptStore, type LinkStore, MemberExistsError, type MemberStore, type SessionStore, type TeamStore } from "../store.ts";

/** Referenced tables first. Two-factor added four (20261026030000_team_login_security.sql), email codes one (20261026090000_team_two_factor_rule.sql). */
export const TEAM_TABLES = ["team_members", "team_sessions", "team_links", "team_login_failures", "team_two_factor", "team_recovery_codes", "team_login_challenges", "team_email_changes", "team_email_codes"] as const;
type TeamTable = (typeof TEAM_TABLES)[number];

/** Postgres hands back timestamptz as `2026-10-23T19:36:00.123+00:00`; the schemas want ISO with Z. */
const isoOf = (value: string) => new Date(value).toISOString();
const isoOrNull = (value: string | null) => (value === null ? null : isoOf(value));

const memberRowSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.string(),
  password_hash: z.string().nullable(),
  created_at: z.string(),
  last_login_at: z.string().nullable(),
  /** Nullish: a database without the Oct 26 migration has no such column. */
  display_name: z.string().nullish(),
  /** Missing until 20261026090000_team_two_factor_rule.sql is applied. */
  is_machine: z.boolean().nullish(),
});
const sessionRowSchema = z.object({ token_hash: z.string(), member_id: z.string(), created_at: z.string(), expires_at: z.string(), last_seen_at: z.string().nullish() });
const linkRowSchema = z.object({ token_hash: z.string(), member_id: z.string(), created_at: z.string(), expires_at: z.string(), purpose: z.string(), used_at: z.string().nullable() });
/** A session row with its member embedded through the member_id foreign key (PostgREST resource embedding). */
const sessionWithMemberRowSchema = z.object({ ...sessionRowSchema.shape, member: z.unknown() });
/** The member's two-factor row, embedded one-to-one through team_two_factor.member_id: null when they never started enrolment. */
const embeddedTwoFactorSchema = z.object({ two_factor: z.object({ enabled_at: z.string().nullable() }).nullable() });

const memberOf = (row: unknown): TeamMember => {
  const r = memberRowSchema.parse(row);
  return teamMemberSchema.parse({ id: r.id, email: r.email, name: r.name, role: r.role, passwordHash: r.password_hash, createdAt: isoOf(r.created_at), lastLoginAt: isoOrNull(r.last_login_at), displayName: r.display_name ?? null, isMachine: r.is_machine ?? false });
};
const sessionOf = (row: unknown) => {
  const r = sessionRowSchema.parse(row);
  return storedSessionSchema.parse({ tokenHash: r.token_hash, memberId: r.member_id, createdAt: isoOf(r.created_at), expiresAt: isoOf(r.expires_at), lastSeenAt: r.last_seen_at == null ? null : isoOf(r.last_seen_at) });
};
const linkOf = (row: unknown) => {
  const r = linkRowSchema.parse(row);
  return storedLinkSchema.parse({ tokenHash: r.token_hash, memberId: r.member_id, purpose: r.purpose, createdAt: isoOf(r.created_at), expiresAt: isoOf(r.expires_at), usedAt: isoOrNull(r.used_at) });
};

function memberChangesRow(changes: MemberChanges): Record<string, string | boolean | null> {
  return {
    ...(changes.name === undefined ? {} : { name: changes.name }),
    ...(changes.email === undefined ? {} : { email: changes.email }),
    ...(changes.role === undefined ? {} : { role: changes.role }),
    ...(changes.passwordHash === undefined ? {} : { password_hash: changes.passwordHash }),
    ...(changes.lastLoginAt === undefined ? {} : { last_login_at: changes.lastLoginAt }),
    ...(changes.displayName === undefined ? {} : { display_name: changes.displayName }),
    ...(changes.isMachine === undefined ? {} : { is_machine: changes.isMachine }),
  };
}


function supabaseMembers(client: SupabaseClient, table: string): MemberStore {
  const findBy = async (column: "id" | "email", value: string) => {
    const row = rowOf(`Read team member by ${column}`, await client.from(table).select("*").eq(column, value).maybeSingle());
    return row === null ? null : memberOf(row);
  };
  return {
    list: async () => rowsOf("List team", await client.from(table).select("*").order("created_at").order("email")).map(memberOf),
    findById: (id) => findBy("id", id),
    findByEmail: (email) => findBy("email", email),
    async insert(member) {
      const { id, email, name, role, passwordHash, createdAt, lastLoginAt } = teamMemberSchema.parse(member);
      const { error } = await client.from(table).insert({ id, email, name, role, password_hash: passwordHash, created_at: createdAt, last_login_at: lastLoginAt });
      if (isUniqueViolation(error)) throw new MemberExistsError(`${email} is already on the team`);
      if (error !== null) throw supabaseError("Add team member", error);
    },
    async update(id, changes) {
      const result = await client.from(table).update(memberChangesRow(changes)).eq("id", id).select("id");
      if (isUniqueViolation(result.error)) throw new MemberExistsError(`${changes.email ?? ""} is already on the team`);
      return rowsOf("Update team member", result).length === 1;
    },
    /** Sessions and links go with the member (on delete cascade). */
    remove: async (id) => rowsOf("Remove team member", await client.from(table).delete().eq("id", id).select("id")).length === 1,
  };
}

function supabaseSessions(client: SupabaseClient, table: string, membersTable: string, twoFactorTable: string): SessionStore {
  return {
    async insert(session) {
      const { tokenHash, memberId, createdAt, expiresAt } = storedSessionSchema.parse(session);
      failIf("Start session", (await client.from(table).insert({ token_hash: tokenHash, member_id: memberId, created_at: createdAt, expires_at: expiresAt })).error);
    },
    async find(tokenHash) {
      const row = rowOf("Read session", await client.from(table).select("*").eq("token_hash", tokenHash).maybeSingle());
      return row === null ? null : sessionOf(row);
    },
    /** One round trip for the login check on every page: the session, the member it belongs to and whether their two-factor is on. */
    async findWithMember(tokenHash) {
      const query = client.from(table).select(`*, member:${membersTable}(*, two_factor:${twoFactorTable}(enabled_at))`).eq("token_hash", tokenHash).maybeSingle();
      const row = rowOf("Read session with member", await query);
      if (row === null) return null;
      const parsed = sessionWithMemberRowSchema.parse(row);
      if (parsed.member === null) throw new Error("Read session with member: the session's member is missing");
      const { two_factor: twoFactor } = embeddedTwoFactorSchema.parse(parsed.member);
      return { session: sessionOf(parsed), member: memberOf(parsed.member), hasTwoFactor: twoFactor !== null && twoFactor.enabled_at !== null };
    },
    remove: async (tokenHash) => failIf("End session", (await client.from(table).delete().eq("token_hash", tokenHash)).error),
    removeAllOf: async (memberId) => failIf("End sessions of a member", (await client.from(table).delete().eq("member_id", memberId)).error),
    removeExpired: async (now) => failIf("Remove expired sessions", (await client.from(table).delete().lte("expires_at", now.toISOString())).error),
    touch: async (tokenHash, at) => failIf("Note a session's request", (await client.from(table).update({ last_seen_at: at.toISOString() }).eq("token_hash", tokenHash)).error),
  };
}

function supabaseLinks(client: SupabaseClient, table: string): LinkStore {
  return {
    async replace(link) {
      const { tokenHash, memberId, purpose, createdAt, expiresAt } = storedLinkSchema.parse(link);
      failIf("Drop older setup links", (await client.from(table).delete().eq("member_id", memberId).is("used_at", null)).error);
      failIf("Store setup link", (await client.from(table).insert({ token_hash: tokenHash, member_id: memberId, purpose, created_at: createdAt, expires_at: expiresAt })).error);
    },
    async find(tokenHash) {
      const row = rowOf("Read setup link", await client.from(table).select("*").eq("token_hash", tokenHash).maybeSingle());
      return row === null ? null : linkOf(row);
    },
    /** One UPDATE ... WHERE used_at IS NULL AND expires_at > now: of two concurrent uses only one matches. */
    async consume(tokenHash, now) {
      const at = now.toISOString();
      const query = client.from(table).update({ used_at: at }).eq("token_hash", tokenHash).is("used_at", null).gt("expires_at", at).select("*");
      const [row, ...others] = rowsOf("Use setup link", await query);
      return row !== undefined && others.length === 0 ? linkOf(row) : null;
    },
    removeOpenOf: async (memberId) => failIf("Drop open setup links", (await client.from(table).delete().eq("member_id", memberId).is("used_at", null)).error),
    async latestOf(memberId) {
      const row = rowOf("Read open setup link", await client.from(table).select("*").eq("member_id", memberId).is("used_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle());
      return row === null ? null : linkOf(row);
    },
  };
}

function supabaseAttempts(client: SupabaseClient, table: string): AttemptStore {
  return {
    record: async (keyHash, at) => failIf("Record failed login", (await client.from(table).insert({ key_hash: keyHash, failed_at: at.toISOString() })).error),
    async countSince(keyHash, since) {
      const { count, error } = await client.from(table).select("id", { count: "exact", head: true }).eq("key_hash", keyHash).gte("failed_at", since.toISOString());
      failIf("Count failed logins", error);
      if (count === null) throw new Error("Count failed logins: no count came back");
      return count;
    },
    clear: async (keyHash) => failIf("Clear failed logins", (await client.from(table).delete().eq("key_hash", keyHash)).error),
    removeBefore: async (cutoff) => failIf("Remove old failed logins", (await client.from(table).delete().lt("failed_at", cutoff.toISOString())).error),
    removeAt: async (keyHash, at) => failIf("Take back a login try", (await client.from(table).delete().eq("key_hash", keyHash).eq("failed_at", at.toISOString())).error),
  };
}

/** The team in Postgres (supabase/migrations, team_* tables), through the service role only. */
export function createSupabaseTeamStore(options: SupabaseOptions): TeamStore {
  const client = createServiceClient(options);
  const name = (table: TeamTable) => `${options.tablePrefix ?? ""}${table}`;
  return {
    members: supabaseMembers(client, name("team_members")),
    sessions: supabaseSessions(client, name("team_sessions"), name("team_members"), name("team_two_factor")),
    links: supabaseLinks(client, name("team_links")),
    attempts: supabaseAttempts(client, name("team_login_failures")),
    twoFactor: supabaseTwoFactor(client, name("team_two_factor"), name("team_recovery_codes")),
    challenges: supabaseChallenges(client, name("team_login_challenges")),
    emailChanges: supabaseEmailChanges(client, name("team_email_changes")),
    emailCodes: supabaseEmailCodes(client, name("team_email_codes")),
  };
}
