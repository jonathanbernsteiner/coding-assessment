/** Two-factor in Postgres (team_two_factor, team_recovery_codes, team_login_challenges) and pending email changes (team_email_changes), service role only. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isUniqueViolation, supabaseError } from "../../storage/supabase/client.ts";
import { storedEmailChangeSchema, storedEmailCodeSchema, storedLoginChallengeSchema, storedTwoFactorSchema } from "../schema.ts";
import type { EmailChangeStore, EmailCodeStore, LoginChallengeStore, TwoFactorStore } from "../store.ts";
import { countOf, failIf, rowOf, rowsOf } from "./supabase-rows.ts";

const isoOf = (value: string) => new Date(value).toISOString();

const twoFactorRowSchema = z.object({ member_id: z.string(), secret_sealed: z.string(), enabled_at: z.string().nullable(), last_step: z.coerce.number().nullable(), created_at: z.string() });
const challengeRowSchema = z.object({ token_hash: z.string(), member_id: z.string(), created_at: z.string(), expires_at: z.string() });

function twoFactorOf(row: unknown) {
  const r = twoFactorRowSchema.parse(row);
  return storedTwoFactorSchema.parse({ memberId: r.member_id, sealedSecret: r.secret_sealed, enabledAt: r.enabled_at === null ? null : isoOf(r.enabled_at), lastStep: r.last_step, createdAt: isoOf(r.created_at) });
}

function challengeOf(row: unknown) {
  const r = challengeRowSchema.parse(row);
  return storedLoginChallengeSchema.parse({ tokenHash: r.token_hash, memberId: r.member_id, createdAt: isoOf(r.created_at), expiresAt: isoOf(r.expires_at) });
}

export function supabaseTwoFactor(client: SupabaseClient, table: string, codesTable: string): TwoFactorStore {
  async function replaceRecoveryCodes(memberId: string, codeHashes: readonly string[]): Promise<void> {
    failIf("Drop old recovery codes", (await client.from(codesTable).delete().eq("member_id", memberId)).error);
    if (codeHashes.length === 0) return;
    failIf("Store recovery codes", (await client.from(codesTable).insert(codeHashes.map((code_hash) => ({ code_hash, member_id: memberId })))).error);
  }
  return {
    async find(memberId) {
      const row = rowOf("Read two-factor", await client.from(table).select("*").eq("member_id", memberId).maybeSingle());
      return row === null ? null : twoFactorOf(row);
    },
    /** Drops an unfinished enrolment; an enabled row stays, so the insert then collides and answers false. */
    async begin(record) {
      const { memberId, sealedSecret, createdAt } = storedTwoFactorSchema.parse(record);
      failIf("Drop unfinished two-factor", (await client.from(table).delete().eq("member_id", memberId).is("enabled_at", null)).error);
      const { error } = await client.from(table).insert({ member_id: memberId, secret_sealed: sealedSecret, created_at: createdAt });
      if (isUniqueViolation(error)) return false;
      if (error !== null) throw supabaseError("Start two-factor", error);
      return true;
    },
    async enable(memberId, at, codeHashes) {
      const rows = rowsOf("Turn two-factor on", await client.from(table).update({ enabled_at: at.toISOString() }).eq("member_id", memberId).is("enabled_at", null).select("member_id"));
      if (rows.length !== 1) return false;
      await replaceRecoveryCodes(memberId, codeHashes);
      return true;
    },
    /** One UPDATE ... WHERE last_step IS NULL OR last_step < $step: of two uses of one code only one matches. */
    async useStep(memberId, step) {
      const query = client.from(table).update({ last_step: step }).eq("member_id", memberId).not("enabled_at", "is", null).or(`last_step.is.null,last_step.lt.${step}`).select("member_id");
      return rowsOf("Use a two-factor code", await query).length === 1;
    },
    /** The recovery codes go with it: they only make sense next to an app. */
    async remove(memberId) {
      failIf("Remove recovery codes", (await client.from(codesTable).delete().eq("member_id", memberId)).error);
      failIf("Remove two-factor", (await client.from(table).delete().eq("member_id", memberId)).error);
    },
    listEnabled: async () => rowsOf("List two-factor", await client.from(table).select("member_id").not("enabled_at", "is", null)).map((row) => z.object({ member_id: z.string() }).parse(row).member_id),
    replaceRecoveryCodes,
    async useRecoveryCode(memberId, codeHash, at) {
      const query = client.from(codesTable).update({ used_at: at.toISOString() }).eq("code_hash", codeHash).eq("member_id", memberId).is("used_at", null).select("code_hash");
      return rowsOf("Use a recovery code", await query).length === 1;
    },
    countRecoveryCodes: async (memberId) => countOf("Count recovery codes", await client.from(codesTable).select("code_hash", { count: "exact", head: true }).eq("member_id", memberId).is("used_at", null)),
  };
}

export function supabaseChallenges(client: SupabaseClient, table: string): LoginChallengeStore {
  return {
    async insert(challenge) {
      const { tokenHash, memberId, createdAt, expiresAt } = storedLoginChallengeSchema.parse(challenge);
      failIf("Start two-factor login", (await client.from(table).insert({ token_hash: tokenHash, member_id: memberId, created_at: createdAt, expires_at: expiresAt })).error);
    },
    async find(tokenHash) {
      const row = rowOf("Read two-factor login", await client.from(table).select("*").eq("token_hash", tokenHash).maybeSingle());
      return row === null ? null : challengeOf(row);
    },
    /** One DELETE ... WHERE expires_at > now RETURNING: of two uses only one gets the row. */
    async consume(tokenHash, now) {
      const [row, ...others] = rowsOf("Use two-factor login", await client.from(table).delete().eq("token_hash", tokenHash).gt("expires_at", now.toISOString()).select("*"));
      return row !== undefined && others.length === 0 ? challengeOf(row) : null;
    },
    removeAllOf: async (memberId) => failIf("End two-factor logins of a member", (await client.from(table).delete().eq("member_id", memberId)).error),
    removeExpired: async (now) => failIf("Remove expired two-factor logins", (await client.from(table).delete().lte("expires_at", now.toISOString())).error),
  };
}

const emailChangeRowSchema = z.object({ ...challengeRowSchema.shape, new_email: z.string() });

function emailChangeOf(row: unknown) {
  const r = emailChangeRowSchema.parse(row);
  return storedEmailChangeSchema.parse({ tokenHash: r.token_hash, memberId: r.member_id, newEmail: r.new_email, createdAt: isoOf(r.created_at), expiresAt: isoOf(r.expires_at) });
}

export function supabaseEmailChanges(client: SupabaseClient, table: string): EmailChangeStore {
  return {
    async replace(change) {
      const { tokenHash, memberId, newEmail, createdAt, expiresAt } = storedEmailChangeSchema.parse(change);
      failIf("Drop older email changes", (await client.from(table).delete().eq("member_id", memberId)).error);
      failIf("Store email change", (await client.from(table).insert({ token_hash: tokenHash, member_id: memberId, new_email: newEmail, created_at: createdAt, expires_at: expiresAt })).error);
    },
    async find(tokenHash) {
      const row = rowOf("Read email change", await client.from(table).select("*").eq("token_hash", tokenHash).maybeSingle());
      return row === null ? null : emailChangeOf(row);
    },
    async consume(tokenHash, now) {
      const [row, ...others] = rowsOf("Use email change", await client.from(table).delete().eq("token_hash", tokenHash).gt("expires_at", now.toISOString()).select("*"));
      return row !== undefined && others.length === 0 ? emailChangeOf(row) : null;
    },
    removeAllOf: async (memberId) => failIf("Drop email changes of a member", (await client.from(table).delete().eq("member_id", memberId)).error),
  };
}

export function supabaseEmailCodes(client: SupabaseClient, table: string): EmailCodeStore {
  return {
    async put(code) {
      const { memberId, codeHash, createdAt, expiresAt } = storedEmailCodeSchema.parse(code);
      failIf("Store a login code", (await client.from(table).upsert({ member_id: memberId, code_hash: codeHash, created_at: createdAt, expires_at: expiresAt }, { onConflict: "member_id" })).error);
    },
    /** One DELETE ... WHERE member_id AND code_hash AND expires_at > now RETURNING: a code works once. */
    async consume(memberId, codeHash, now) {
      const query = client.from(table).delete().eq("member_id", memberId).eq("code_hash", codeHash).gt("expires_at", now.toISOString()).select("member_id");
      return rowsOf("Use a login code", await query).length === 1;
    },
    remove: async (memberId) => failIf("Drop a login code", (await client.from(table).delete().eq("member_id", memberId)).error),
  };
}
