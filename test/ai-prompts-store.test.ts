import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { createJsonFileAiPromptsRepository } from "../lib/ai-prompts/json-file-repository.ts";
import { AI_SESSIONS_ARCHIVE, buildAiPromptsRecord, emptyAiPromptsRecord } from "../lib/ai-prompts/record.ts";
import { type AiPromptsRecord, countPrompts } from "../lib/ai-prompts/schema.ts";
import { candidatePromptsPerTool } from "../lib/review/prompts-count.ts";
import { MINUTE_MS } from "../lib/invite/timer.ts";
import { submitAssessment } from "../lib/services/submit.ts";
import { ARTIFACT_NAMES } from "../lib/storage/artifact-store.ts";
import { bootAndEnter, createTestContext, START, type TestContext } from "./helpers.ts";

const run = promisify(execFile);
const FIXTURES = join(import.meta.dirname, "fixtures", "ai-sessions");
const TOKEN = "a".repeat(64);
const CLAUDE_SESSION = "6a7187cd-5d9e-4335-9073-38887de6394c";

/** The archive the workspace would pack: the fixtures at the paths the tools write to, relative to the home folder. */
export async function fixtureArchive(): Promise<Buffer> {
  const home = await mkdtemp(join(tmpdir(), "ai-sessions-home-"));
  try {
    const place = async (fixture: string, path: string) => {
      await mkdir(join(home, path, ".."), { recursive: true });
      await copyFile(join(FIXTURES, fixture), join(home, path));
    };
    await place("claude-code.jsonl", `.claude/projects/-vercel-sandbox-library-loans/${CLAUDE_SESSION}.jsonl`);
    await place("claude-history.jsonl", ".claude/history.jsonl");
    await place("codex-rollout.jsonl", ".codex/sessions/2026/10/24/rollout-2026-10-24T20-30-00-019a1b2c.jsonl");
    await place("copilot-events.jsonl", ".copilot/session-state/7c1e2d3f-0000-4000-8000-000000000003/events.jsonl");
    await place("aider.chat.history.md", ".aider.chat.history.md");
    await writeFile(join(home, ".bash_history"), "ls\nclaude\n");
    const archive = join(home, "out.tar.gz");
    await run("tar", ["-czf", archive, "-C", home, ".claude", ".codex", ".copilot", ".bash_history", ".aider.chat.history.md"]);
    return await readFile(archive);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

function record(overrides: Partial<AiPromptsRecord> = {}): AiPromptsRecord {
  return {
    version: 1,
    token: TOKEN,
    collectedAt: START.toISOString(),
    sessions: [{ tool: "codex", sessionId: "s1", startedAt: null, messages: [{ role: "user", at: null, text: "hi", toolCalls: [] }] }],
    unreadable: [],
    ...overrides,
  };
}

let dataDir: string;
afterEach(() => rm(dataDir, { recursive: true, force: true }));

describe("the AI prompts record", () => {
  it("is built from the packed session files, every tool in it", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "ai-record-"));
    const built = buildAiPromptsRecord(TOKEN, await fixtureArchive(), START);
    expect(built.token).toBe(TOKEN);
    expect(built.collectedAt).toBe(START.toISOString());
    expect(built.unreadable).toEqual([]);
    expect(candidatePromptsPerTool(built)).toEqual([
      { tool: "claude-code", prompts: 5 },
      { tool: "codex", prompts: 2 },
      { tool: "copilot", prompts: 1 },
      { tool: "aider", prompts: 4 },
    ]);
  });

  it("is empty without an archive, and names an archive that cannot be opened", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "ai-record-"));
    expect(buildAiPromptsRecord(TOKEN, null, START)).toEqual(emptyAiPromptsRecord(TOKEN, START));
    const broken = buildAiPromptsRecord(TOKEN, Buffer.from("not a gzip"), START);
    expect(broken.sessions).toEqual([]);
    expect(broken.unreadable).toHaveLength(1);
    expect(broken.unreadable[0]?.startsWith(`${AI_SESSIONS_ARCHIVE}: `)).toBe(true);
  });
});

describe("the JSON file repository", () => {
  it("stores one record per invite, replaces it on a second save, reads it back and deletes it", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "ai-repo-"));
    const repo = createJsonFileAiPromptsRepository(dataDir);
    expect(await repo.get(TOKEN)).toBeNull();
    await repo.save(record());
    expect(await repo.get(TOKEN)).toEqual(record());
    await repo.save(record({ sessions: [] }));
    expect(await repo.get(TOKEN)).toEqual(record({ sessions: [] }));
    await repo.delete(TOKEN);
    await repo.delete(TOKEN);
    expect(await repo.get(TOKEN)).toBeNull();
  });

  it("refuses records off the schema and tokens that are not tokens", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "ai-repo-"));
    const repo = createJsonFileAiPromptsRepository(dataDir);
    await expect(repo.save(record({ version: 2 as unknown as 1 }))).rejects.toThrow();
    await expect(repo.get("../../etc/passwd")).rejects.toThrow(/64 hex characters/);
    await mkdir(join(dataDir, "ai-prompts"), { recursive: true });
    await writeFile(join(dataDir, "ai-prompts", `${TOKEN}.json`), "{ not json");
    await expect(repo.get(TOKEN)).rejects.toThrow(/unreadable/);
  });
});

describe("submit", () => {
  let ctx: TestContext;
  afterEach(() => ctx?.cleanup());

  it("stores the packed sessions as an artifact and the parsed record, with the messages", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "ai-submit-"));
    ctx = await createTestContext({ aiSessions: await fixtureArchive() });
    const invite = await ctx.newInvite();
    await bootAndEnter(ctx.deps, invite.token);
    ctx.clock.advance(5 * MINUTE_MS);
    const submitted = await submitAssessment(ctx.deps, invite.token, "candidate");
    if (submitted.state.status !== "submitted") throw new Error("expected a submitted invite");
    expect(submitted.state.submission?.aiSessions?.key).toBe(`${invite.token}/${ARTIFACT_NAMES.aiSessions}`);
    const stored = await ctx.deps.aiPrompts.get(invite.token);
    expect(stored?.collectedAt).toBe(ctx.clock.now().toISOString());
    expect(countPrompts(stored ?? { sessions: [] })).toBe(12);
    expect(stored?.sessions.find((session) => session.tool === "claude-code")?.messages[0]?.text).toBe("Which module should I read first?");
  });

  it("stores an empty record and no artifact when the candidate used no tool", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "ai-submit-"));
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootAndEnter(ctx.deps, invite.token);
    const submitted = await submitAssessment(ctx.deps, invite.token, "candidate");
    if (submitted.state.status !== "submitted") throw new Error("expected a submitted invite");
    expect(submitted.state.submission?.aiSessions).toBeNull();
    expect(await ctx.deps.aiPrompts.get(invite.token)).toEqual(emptyAiPromptsRecord(invite.token, ctx.clock.now()));
  });

  it("goes on with the submit when the record cannot be stored", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "ai-submit-"));
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootAndEnter(ctx.deps, invite.token);
    const deps = { ...ctx.deps, aiPrompts: { ...ctx.deps.aiPrompts, save: async () => { throw new Error("table missing"); } } };
    const submitted = await submitAssessment(deps, invite.token, "candidate");
    expect(submitted.state).toMatchObject({ status: "submitted", collectionError: null });
    expect(await ctx.deps.aiPrompts.get(invite.token)).toBeNull();
  });

  it("goes on with the submit when the session archive cannot be stored, and still stores the record", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "ai-submit-"));
    ctx = await createTestContext({ aiSessions: await fixtureArchive() });
    const invite = await ctx.newInvite();
    await bootAndEnter(ctx.deps, invite.token);
    const put: typeof ctx.deps.artifacts.put = async (token, name, body) => {
      if (name === ARTIFACT_NAMES.aiSessions) throw new Error("bucket refused");
      return ctx.deps.artifacts.put(token, name, body);
    };
    const deps = { ...ctx.deps, artifacts: { ...ctx.deps.artifacts, put } };
    const submitted = await submitAssessment(deps, invite.token, "candidate");
    if (submitted.state.status !== "submitted") throw new Error("expected a submitted invite");
    expect(submitted.state.collectionError).toBeNull();
    expect(submitted.state.submission?.aiSessions).toBeNull();
    expect(submitted.state.submission?.tarball).not.toBeNull();
    expect(countPrompts((await ctx.deps.aiPrompts.get(invite.token)) ?? { sessions: [] })).toBe(12);
  });
});
