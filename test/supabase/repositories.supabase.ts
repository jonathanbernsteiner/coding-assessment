/** The Postgres repositories against real tables: round trips and the compare-and-set guards. */
import { describe, expect, it } from "vitest";
import { emptyAiPromptsRecord } from "../../lib/ai-prompts/record.ts";
import { createInvite } from "../../lib/services/create-invite.ts";
import { InviteExistsError } from "../../lib/storage/invite-repository.ts";
import type { TranscriptRecord } from "../../lib/transcription/record.ts";
import { START } from "../helpers.ts";
import { newToken, testStores } from "./context.ts";

const PARALLEL = 6;
const runId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function transcript(token: string, overrides: Partial<TranscriptRecord> = {}): TranscriptRecord {
  return {
    token,
    walkthroughVersion: "0123456789abcdef",
    runId: runId(1),
    status: "transcribing",
    startedAt: START.toISOString(),
    finishedAt: null,
    error: null,
    model: "whisper-1",
    questions: [],
    ...overrides,
  };
}

describe("Supabase invite repository", () => {
  it("creates, reads and refuses a second invite with the same token", async () => {
    const { invites, challenges } = testStores();
    const invite = await createInvite({ invites, challenges, now: () => START }, { name: "Ada Lovelace", email: "ada@example.com" });
    expect(await invites.findByToken(invite.token)).toEqual(invite);
    await expect(invites.create(invite)).rejects.toBeInstanceOf(InviteExistsError);
    expect(await invites.findByToken(newToken())).toBeNull();
    await expect(invites.findByToken("not-a-token")).rejects.toThrow(/64 hex/);
  });

  it("saves only over the version it read, and lets exactly one of many concurrent saves win", async () => {
    const { invites, challenges } = testStores();
    const invite = await createInvite({ invites, challenges, now: () => START }, { name: "Grace Hopper", email: "grace@example.com" });
    const next = { ...invite, version: invite.version + 1, state: { status: "booting" as const, since: START.toISOString() } };
    const results = await Promise.all(Array.from({ length: PARALLEL }, () => invites.save(next, invite.version)));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await invites.save(next, invite.version)).toBe(false);
    expect((await invites.findByToken(invite.token))?.state.status).toBe("booting");
    expect((await invites.listByStatus(["booting"])).map((found) => found.token)).toContain(invite.token);
    expect((await invites.listByStatus(["invited"])).map((found) => found.token)).not.toContain(invite.token);
  });
});

describe("Supabase invite repository, company side", () => {
  it("lists invites by email and round trips the company fields", async () => {
    const { invites, challenges } = testStores();
    const email = `company-${newToken().slice(0, 12)}@example.com`;
    const create = (name: string) => createInvite({ invites, challenges, now: () => START }, { name, email: email.toUpperCase() });
    const [first, second] = await Promise.all([create("Ada Lovelace"), create("Ada L.")]);
    await createInvite({ invites, challenges, now: () => START }, { name: "Grace Hopper", email: `other-${email}` });
    expect((await invites.listByEmail(email)).map((invite) => invite.token).sort()).toEqual([first.token, second.token].sort());
    expect(await invites.listByEmail(`nobody-${email}`)).toEqual([]);

    const extension = { days: 3, reason: "Travelling", at: START.toISOString() };
    const changed = { ...first, version: first.version + 1, emailedAt: START.toISOString(), deadline: "2026-11-03T07:59:59.000Z", extension, removedAt: START.toISOString() };
    expect(await invites.save(changed, first.version)).toBe(true);
    expect(await invites.findByToken(first.token)).toEqual(changed);
  });
});

describe("Supabase transcript repository", () => {
  it("claims once, finishes only for the owning run, and lists records", async () => {
    const { transcripts } = testStores();
    const token = newToken();
    const claims = await Promise.all(
      Array.from({ length: PARALLEL }, (_, index) => transcripts.claim(transcript(token, { runId: runId(index + 1) }), (current) => current === null)),
    );
    expect(claims.filter(Boolean)).toHaveLength(1);
    const owner = await transcripts.get(token);
    expect(owner?.status).toBe("transcribing");

    expect(await transcripts.finish(transcript(token, { runId: runId(99), status: "ready" }))).toBe(false);
    expect(await transcripts.finish({ ...(owner as TranscriptRecord), status: "failed", error: "boom" })).toBe(true);
    expect((await transcripts.list()).map((record) => record.token)).toContain(token);
  });

  it("replaces a record only while it still is what the caller judged", async () => {
    const { transcripts } = testStores();
    const token = newToken();
    expect(await transcripts.claim(transcript(token, { status: "failed" }), () => true)).toBe(true);
    const retry = (n: number) => transcripts.claim(transcript(token, { runId: runId(n) }), (current) => current?.status === "failed");
    const results = await Promise.all(Array.from({ length: PARALLEL }, (_, index) => retry(index + 10)));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await transcripts.get(token))?.status).toBe("transcribing");
  });
});

describe("Supabase AI prompts repository", () => {
  it("stores one record per invite, replaces it on a second save, and deletes it", async () => {
    const { invites, challenges, aiPrompts } = testStores();
    const { token } = await createInvite({ invites, challenges, now: () => START }, { name: "Ada Lovelace", email: "ada-prompts@example.com" });
    expect(await aiPrompts.get(token)).toBeNull();
    const first = emptyAiPromptsRecord(token, START);
    await aiPrompts.save(first);
    expect(await aiPrompts.get(token)).toEqual(first);
    const second = { ...first, sessions: [{ tool: "codex" as const, sessionId: "s1", startedAt: null, messages: [{ role: "user" as const, at: null, text: "hi", toolCalls: [] }] }] };
    await aiPrompts.save(second);
    expect(await aiPrompts.get(token)).toEqual(second);
    await aiPrompts.delete(token);
    expect(await aiPrompts.get(token)).toBeNull();
    // The row needs its invite: the foreign key refuses a record of an unknown token.
    await expect(aiPrompts.save(emptyAiPromptsRecord(newToken(), START))).rejects.toThrow(/Save AI prompts/);
  });
});
