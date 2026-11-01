/** Challenge folders: every folder registered and valid, its starter readable, broken settings refused by name. */
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_CHALLENGE_ID, REGISTERED_CHALLENGES } from "../challenges/index.ts";
import { challengeTiming, NO_OVERRIDES } from "../lib/challenges/clocks.ts";
import { CHALLENGE_SEEDS, challengeById, choicesOf, parseChallenges, seedOf, UnknownChallengeError } from "../lib/challenges/registry.ts";
import { questionCountOf } from "../lib/walkthrough/timing.ts";
import { repoDirOf, sandboxTimeoutMsOf, starterAuthorOf, starterDirOf } from "../workspace/config.ts";
import { readStarterFiles } from "../workspace/repo.ts";
import { SAMPLE } from "./challenge.ts";

const CHALLENGES_DIR = join(process.cwd(), "challenges");
const MINUTE_MS = 60_000;

async function challengeFolders(): Promise<readonly string[]> {
  const entries = await readdir(CHALLENGES_DIR, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).toSorted();
}

/** Library Loans's seed with some fields changed: what a mistyped challenge.json looks like. */
const { version: _version, updatedAt: _updatedAt, snapshotId: _snapshotId, snapshotState: _snapshotState, snapshotAt: _snapshotAt, snapshotError: _snapshotError, starterArchive: _starterArchive, archivedAt: _archivedAt, desktopEditors: _desktopEditors, ...SEED } = SAMPLE;
const settingsWith = (changes: Record<string, unknown>) => ({ ...SEED, ...changes });
const parseOne = (settings: unknown, folder: string = "library-loans") => parseChallenges([{ folder, settings }], folder);

describe("the challenge folders", () => {
  it("registers every folder under challenges/ in challenges/index.ts", async () => {
    expect(REGISTERED_CHALLENGES.map((entry) => entry.folder).toSorted()).toEqual(await challengeFolders());
    expect(CHALLENGE_SEEDS.map((challenge) => challenge.id)).toContain(DEFAULT_CHALLENGE_ID);
  });

  it("gives every challenge a starter folder with its README in it", async () => {
    for (const challenge of CHALLENGE_SEEDS) {
      const readme = await stat(join(starterDirOf(challenge.id), challenge.readme));
      expect(readme.isFile(), `${challenge.id}: ${challenge.readme}`).toBe(true);
    }
  });

  it("holds Library Loans as its folder defines it", () => {
    expect(SAMPLE).toMatchObject({
      id: "library-loans",
      title: "Library Loans",
      role: "Software Engineer",
      timeLimitMinutes: 30,
      deadlineDays: 7,
      readSeconds: 20,
      readme: "README.md",
    });
    expect(SAMPLE.questions.map((question) => question.answerSeconds)).toEqual([120, 90, 120, 150]);
    expect(SAMPLE.transcriptionHint).toMatch(/hold queue/);
  });

  it("copies the starter folder into the sandbox repo named after the id, all 7 files", async () => {
    const files = await readStarterFiles("library-loans");
    expect(files).toHaveLength(7);
    expect(files.every((file) => file.path.startsWith("/vercel/sandbox/library-loans/"))).toBe(true);
    expect(files.map((file) => file.path)).toContain("/vercel/sandbox/library-loans/README.md");
    expect(files.map((file) => file.path)).toContain("/vercel/sandbox/library-loans/NOTES.md");
    expect(repoDirOf("library-loans")).toBe("/vercel/sandbox/library-loans");
    expect(starterAuthorOf(SAMPLE)).toEqual({ name: "Library Loans", email: "starter@library-loans.invalid" });
    expect(sandboxTimeoutMsOf(SAMPLE)).toBe(35 * MINUTE_MS);
    await expect(readStarterFiles("no-such-challenge")).rejects.toThrow(/Could not read starter folder .*challenges\/no-such-challenge\/starter/);
  });

  it("takes each challenge's own clocks: read time and one answer time per question", () => {
    const short = settingsWith({ id: "short", readSeconds: 10, questions: [{ text: "Why?", answerSeconds: 90 }, { text: "How?", answerSeconds: 30 }] });
    const [challenge] = parseOne(short, "short");
    if (challenge === undefined) throw new Error("not parsed");
    const timing = challengeTiming(challenge, NO_OVERRIDES);
    expect(timing).toEqual({ breatherMs: 60_000, exploreMs: 60_000, readMs: 10_000, answerMs: [90_000, 30_000] });
    expect(questionCountOf(timing)).toBe(2);
  });
});

describe("the challenge registry", () => {
  it("finds a challenge by id and lists the default first", () => {
    expect(seedOf("library-loans").title).toBe("Library Loans");
    expect(() => seedOf("nope")).toThrow(UnknownChallengeError);
    expect(() => challengeById(CHALLENGE_SEEDS, "nope")).toThrow(UnknownChallengeError);
    expect(choicesOf(CHALLENGE_SEEDS)[0]).toEqual({ id: DEFAULT_CHALLENGE_ID, title: "Library Loans" });
  });

  it("refuses a broken settings file, naming the file and the field", () => {
    expect(() => parseOne(settingsWith({ title: "" }))).toThrow(/challenges\/library-loans\/challenge\.json is invalid: title/);
    expect(() => parseOne(settingsWith({ timeLimitMinutes: 296 }))).toThrow(/timeLimitMinutes/);
    expect(() => parseOne(settingsWith({ readme: "../secrets.txt" }))).toThrow(/readme: The path must stay inside starter/);
    expect(() => parseOne(settingsWith({ questions: [] }))).toThrow(/questions/);
    expect(() => parseOne(settingsWith({ questions: [{ text: "Why?", answerSeconds: 0 }] }))).toThrow(/questions\.0\.answerSeconds/);
    expect(() => parseOne(settingsWith({ readSeconds: 4 }))).toThrow(/readSeconds/);
    expect(() => parseOne(settingsWith({ timelimit: 30 }))).toThrow(/Unrecognized key/);
    expect(() => parseOne(settingsWith({ id: "Bad_Id" }), "Bad_Id")).toThrow(/id: A challenge id is lower case/);
  });

  it("refuses an id that does not match its folder, a repeated id and an unregistered default", () => {
    expect(() => parseOne(settingsWith({ id: "other" }))).toThrow(/has id "other"; it must match its folder/);
    const entry = { folder: "library-loans", settings: SEED };
    expect(() => parseChallenges([entry, entry], "library-loans")).toThrow(/registered twice/);
    expect(() => parseChallenges([entry], "missing")).toThrow(/default challenge "missing" is not registered/);
  });
});
