/**
 * Rules that keep outsiders out, checked on the source so a new table, route or action that forgets
 * one fails here: every table locked to the server, the bucket private, every
 * company route and server action checking the login itself, cron routes behind CRON_SECRET.
 */
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");
/** Reads every source file; slow on a loaded machine. */
const FILE_SCAN_TIMEOUT_MS = 60_000;
const MIGRATIONS = join(ROOT, "supabase", "migrations");

async function filesUnder(dir: string, wanted: (name: string) => boolean): Promise<readonly string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries.filter((entry) => entry.isFile() && wanted(entry.name)).map((entry) => join(entry.parentPath, entry.name));
}

const read = (path: string) => readFile(path, "utf8");
const rel = (path: string) => relative(ROOT, path);

describe("Supabase: the public API keys read and write nothing", () => {
  it("turns RLS on and revokes anon and authenticated on every table a migration creates", async () => {
    const sql = (await Promise.all((await filesUnder(MIGRATIONS, (name) => name.endsWith(".sql"))).toSorted().map(read))).join("\n");
    const tables = [...sql.matchAll(/create table public\.(\w+)/g)].map((match) => match[1] ?? "");
    expect(tables.length).toBeGreaterThan(10);
    for (const table of tables) {
      expect(sql, `RLS on ${table}`).toMatch(new RegExp(`alter table public\\.${table} enable row level security`));
      expect(sql, `revoke on ${table}`).toMatch(new RegExp(`revoke all on table [^;]*public\\.${table}\\b[^;]* from anon, authenticated`));
    }
  });

  it("grants nothing to anon or authenticated, adds no policy, and keeps the bucket private", async () => {
    const sql = (await Promise.all((await filesUnder(MIGRATIONS, (name) => name.endsWith(".sql"))).map(read))).join("\n").toLowerCase();
    expect(sql).not.toMatch(/grant [^;]* to [^;]*\b(anon|authenticated|public)\b/);
    expect(sql).not.toMatch(/create policy/);
    expect(sql).not.toMatch(/security definer/);
    expect(sql).toContain("values ('coding-assessment', 'coding-assessment', false)");
    expect(sql).not.toMatch(/insert into storage\.buckets[^;]*true/);
  });
});

/** Calls that check the login (a member's session or break-glass) inside a route or action. */
const LOGIN_CHECKS = /\b(actorOfRequest|currentActor|currentReviewer|hasReviewerSession|requireReviewer|requireSettingsPage|guarded|guardedTeam|guardedSettings)\(/;
/** The pages and actions an outsider must reach: logging in, Forgot password, the setup link, the new email's confirmation link. */
const OPEN_ACTION_FILES = new Set(["app/r/login/actions.ts", "app/r/login/forgot/actions.ts", "app/r/setup/[token]/actions.ts", "app/r/email/[token]/actions.ts", "app/r/login/second-step-actions.ts"]);

/** Each exported async function with its body, up to the next export. */
function exportedFunctions(source: string): readonly { readonly name: string; readonly body: string }[] {
  const parts = source.split(/\nexport async function /).slice(1);
  return parts.map((part) => ({ name: part.slice(0, part.indexOf("(")), body: part.split(/\nexport /)[0] ?? part }));
}

describe("the company side checks the login in every route and action, not only in the proxy", () => {
  it("every server action under /r checks the login (outsiders may only log in, ask for a reset or use a setup link)", async () => {
    const files = await filesUnder(join(ROOT, "app", "r"), (name) => name.endsWith(".ts") || name.endsWith(".tsx"));
    const actionFiles = (await Promise.all(files.map(async (path) => ({ path, source: await read(path) })))).filter(({ source }) => source.startsWith('"use server"'));
    expect(actionFiles.length).toBeGreaterThan(10);
    for (const { path, source } of actionFiles) {
      if (OPEN_ACTION_FILES.has(rel(path))) continue;
      for (const { name, body } of exportedFunctions(source)) expect(body, `${rel(path)} ${name}`).toMatch(LOGIN_CHECKS);
    }
  });

  it("every route handler under /r checks the login", async () => {
    const routes = await filesUnder(join(ROOT, "app", "r"), (name) => name === "route.ts");
    expect(routes.length).toBeGreaterThan(2);
    for (const path of routes) expect(await read(path), rel(path)).toMatch(/actorOfRequest\(|currentReviewer\(/);
  });

  it("every cron route runs behind CRON_SECRET, and the bearer check is constant time", async () => {
    const crons = await filesUnder(join(ROOT, "app", "api", "cron"), (name) => name === "route.ts");
    expect(crons.length).toBeGreaterThan(3);
    for (const path of crons) expect(await read(path), rel(path)).toContain("runCronJob(request, config");
    expect(await read(join(ROOT, "lib", "server", "bearer.ts"))).toContain("timingSafeEqual");
  });

  it("every candidate route and action parses the invite token before anything else", async () => {
    const candidate = [...(await filesUnder(join(ROOT, "app", "api"), (name) => name === "route.ts")), ...(await filesUnder(join(ROOT, "app", "c"), (name) => name === "route.ts" || name === "actions.ts"))].filter((path) => !path.includes("/cron/"));
    expect(candidate.length).toBeGreaterThan(5);
    for (const path of candidate) expect(await read(path), rel(path)).toMatch(/inviteTokenSchema\.safeParse/);
  });
});

describe("no secret reaches the browser", () => {
  it("never reads a server secret in a client component, and no variable is marked NEXT_PUBLIC_", async () => {
    const ours = (await Promise.all(["app", "components", "lib"].map((dir) => filesUnder(join(ROOT, dir), (name) => /\.(ts|tsx)$/.test(name))))).flat();
    expect(ours.length).toBeGreaterThan(100);
    for (const path of ours) {
      const source = await read(path);
      expect(source, rel(path)).not.toMatch(/NEXT_PUBLIC_/);
      if (!source.startsWith('"use client"')) continue;
      expect(source, rel(path)).not.toMatch(/process\.env\.(?!NODE_ENV)/);
    }
  }, FILE_SCAN_TIMEOUT_MS);
});
