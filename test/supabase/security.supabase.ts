/** The live project's tables and bucket: RLS on, nothing granted to the public keys, bucket private. */
import { randomBytes } from "node:crypto";
import type postgres from "postgres";
import { describe, expect, it } from "vitest";
import { TEAM_TABLES } from "../../lib/team/storage/supabase.ts";
import { withDatabase } from "./database.ts";

/** Thrown at the end of a check on the live tables, so its transaction never commits. */
class RolledBack extends Error {}

/** Runs `work` in a transaction on the live tables and always rolls it back. */
async function inRolledBackTransaction(work: (sql: postgres.TransactionSql) => Promise<void>): Promise<void> {
  await withDatabase(async (sql) => {
    const outcome = await sql
      .begin(async (tx) => {
        await work(tx);
        throw new RolledBack();
      })
      .catch((error: unknown) => error);
    if (!(outcome instanceof RolledBack)) throw outcome;
  });
}

/** True when `statement` fails; a savepoint keeps the transaction usable afterwards. */
async function fails(tx: postgres.TransactionSql, statement: (sp: postgres.TransactionSql) => Promise<unknown>): Promise<boolean> {
  return tx.savepoint((sp) => statement(sp)).then(() => false, () => true);
}

const TABLES = ["invites", "transcripts", "verdicts", "invite_events", "decisions", "challenges", "roles", ...TEAM_TABLES, "settings"] as const;
const PUBLIC_ROLES = ["anon", "authenticated"] as const;
const PRIVILEGES = ["SELECT", "INSERT", "UPDATE", "DELETE"] as const;

describe("Supabase access rules", () => {
  it("has RLS on, no policies and no grants for anon or authenticated on the app tables", async () => {
    await withDatabase(async (sql) => {
      for (const table of TABLES) {
        const [row] = await sql`select relrowsecurity from pg_class where oid = ${`public.${table}`}::regclass`;
        expect(row?.relrowsecurity, `RLS on ${table}`).toBe(true);
        const policies = await sql`select policyname from pg_policies where schemaname = 'public' and tablename = ${table}`;
        expect(policies, `policies on ${table}`).toHaveLength(0);
        for (const role of PUBLIC_ROLES) {
          for (const privilege of PRIVILEGES) {
            const [grant] = await sql`select has_table_privilege(${role}, ${`public.${table}`}, ${privilege}) as allowed`;
            expect(grant?.allowed, `${role} ${privilege} on ${table}`).toBe(false);
          }
        }
      }
    });
  });

  it("has RLS on every table in public, and grants nothing new to the public keys by default (migration 20261026030000)", async () => {
    await withDatabase(async (sql) => {
      const open = await sql`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity and c.relname not like 'test\_%'`;
      expect(open.map((row) => row.relname)).toEqual([]);
      const defaults = await sql`select pg_get_userbyid(d.defaclrole) as owner, d.defaclobjtype as kind, d.defaclacl::text as acl from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace where n.nspname = 'public' and pg_get_userbyid(d.defaclrole) = 'postgres'`;
      for (const row of defaults) expect(String(row.acl), `${row.owner} ${row.kind}`).not.toMatch(/\b(anon|authenticated)=/);
    });
  });

  it("lets the server only read and add history, and refuses any change to a stored event", async () => {
    await withDatabase(async (sql) => {
      const allowed = async (privilege: string) =>
        (await sql`select has_table_privilege('service_role', 'public.invite_events', ${privilege}) as allowed`)[0]?.allowed;
      expect([await allowed("SELECT"), await allowed("INSERT")]).toEqual([true, true]);
      expect([await allowed("UPDATE"), await allowed("DELETE"), await allowed("TRUNCATE")]).toEqual([false, false, false]);
      const triggers = await sql`select tgname from pg_trigger where tgrelid = 'public.invite_events'::regclass and not tgisinternal`;
      expect(triggers.map((row) => row.tgname)).toEqual(["invite_events_append_only"]);
    });
  });

  it("removes an invite's verdicts and history with it, and lets nothing else change or delete an event", async () => {
    await inRolledBackTransaction(async (tx) => {
      const token = randomBytes(32).toString("hex");
      await tx`set local role service_role`;
      await tx`insert into public.invites (token, data) values (${token}, ${tx.json({ token, version: 0, state: { status: "invited" } })})`;
      await tx`insert into public.invite_events (token, key, type, at, data) values (${token}, 'invited', 'invited', now(), ${tx.json({ token, key: "invited", type: "invited" })})`;
      await tx`insert into public.verdicts (token, reviewer_id, data) values (${token}, 'max', ${tx.json({ token, reviewer: { id: "max" }, decision: "yes", version: 1 })})`;
      expect(await fails(tx, (sp) => sp`delete from public.invite_events where token = ${token}`)).toBe(true);
      expect(await fails(tx, (sp) => sp`update public.invite_events set type = 'removed' where token = ${token}`)).toBe(true);
      await tx`reset role`;
      expect(await fails(tx, (sp) => sp`update public.invite_events set type = 'removed' where token = ${token}`)).toBe(true);
      await tx`set local role service_role`;
      const count = async () => (await tx`select (select count(*) from public.invite_events where token = ${token})::int as events, (select count(*) from public.verdicts where token = ${token})::int as verdicts`)[0];
      expect(await count()).toEqual({ events: 1, verdicts: 1 });
      await tx`delete from public.invites where token = ${token}`;
      expect(await count()).toEqual({ events: 0, verdicts: 0 });
    });
  });

  it("keeps the app's bucket (SUPABASE_BUCKET) private with no storage policy naming it", async () => {
    const name = process.env.SUPABASE_BUCKET;
    if (name === undefined || name === "") throw new Error("SUPABASE_BUCKET is not set");
    await withDatabase(async (sql) => {
      const [bucket] = await sql`select public from storage.buckets where id = ${name}`;
      expect(bucket?.public).toBe(false);
      const pattern = `%${name}%`;
      const policies = await sql`select policyname from pg_policies where schemaname = 'storage' and (qual ilike ${pattern} or with_check ilike ${pattern})`;
      expect(policies).toHaveLength(0);
    });
  });
});
