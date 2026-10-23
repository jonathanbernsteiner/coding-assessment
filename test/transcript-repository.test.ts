import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createJsonFileTranscriptRepository } from "../lib/storage/json-file-transcript-repository.ts";
import type { TranscriptRecord } from "../lib/transcription/record.ts";
import { pendingAnswer } from "./transcription-helpers.ts";

const TOKEN = "d".repeat(64);
const OTHER = "e".repeat(64);

function record(overrides: Partial<TranscriptRecord> = {}): TranscriptRecord {
  return {
    token: TOKEN,
    walkthroughVersion: "0123456789abcdef",
    runId: "00000000-0000-4000-8000-000000000001",
    status: "ready",
    startedAt: "2026-10-23T17:00:00.000Z",
    finishedAt: "2026-10-23T17:02:00.000Z",
    error: null,
    model: "whisper-1",
    questions: [{ ...pendingAnswer(1, `${TOKEN}/q1-audio.mp3`), status: "transcribed", text: "Hi.", segments: [{ startSeconds: 0, endSeconds: 1, text: "Hi." }] }],
    ...overrides,
  };
}

let dataDir: string;
afterEach(() => rm(dataDir, { recursive: true, force: true }));

describe("transcript storage", () => {
  it("stores one record per invite and reads it back intact", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "transcripts-repo-"));
    const repo = createJsonFileTranscriptRepository(dataDir);
    expect(await repo.get(TOKEN)).toBeNull();
    expect(await repo.claim(record(), (current) => current === null)).toBe(true);
    expect(await repo.get(TOKEN)).toEqual(record());
    expect(await repo.claim(record({ runId: "00000000-0000-4000-8000-000000000002" }), (current) => current === null)).toBe(false);
    expect((await repo.get(TOKEN))?.runId).toBe(record().runId);
  });

  it("saves a run's outcome only while that run owns the record", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "transcripts-repo-"));
    const repo = createJsonFileTranscriptRepository(dataDir);
    expect(await repo.finish(record())).toBe(false);
    await repo.claim(record({ status: "transcribing" }), () => true);
    expect(await repo.finish(record({ status: "ready" }))).toBe(true);
    expect(await repo.finish(record({ runId: "00000000-0000-4000-8000-0000000000ff", error: "stale" }))).toBe(false);
    expect((await repo.get(TOKEN))?.error).toBeNull();
  });

  it("lists every record and skips a broken file instead of failing", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "transcripts-repo-"));
    const repo = createJsonFileTranscriptRepository(dataDir);
    await repo.claim(record(), () => true);
    await repo.claim(record({ token: OTHER }), () => true);
    await writeFile(join(dataDir, "transcripts", `${"f".repeat(64)}.json`), "{ not json");
    expect((await repo.list()).map((stored) => stored.token).sort()).toEqual([TOKEN, OTHER]);
  });

  it("refuses records that do not match the schema and tokens that are not tokens", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "transcripts-repo-"));
    const repo = createJsonFileTranscriptRepository(dataDir);
    await expect(repo.claim(record({ walkthroughVersion: "nope" }), () => true)).rejects.toThrow();
    await expect(repo.get("../../etc/passwd")).rejects.toThrow(/64 hex characters/);
  });
});
