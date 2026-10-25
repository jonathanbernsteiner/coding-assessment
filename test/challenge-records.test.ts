/** Challenge settings as records: the form limits, the JSON file store, seeding on first read, and the change line. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeChallengeChange } from "../lib/challenges/change-log.ts";
import { createJsonFileChallengeRepository } from "../lib/challenges/json-file-repository.ts";
import { CHALLENGE_SEEDS, choicesOf, DEFAULT_CHALLENGE_ID, UnknownChallengeError } from "../lib/challenges/registry.ts";
import type { ChallengeRepository } from "../lib/challenges/repository.ts";
import { type Challenge, challengeFormSchema } from "../lib/challenges/schema.ts";
import { createChallengeCatalog } from "../lib/challenges/store.ts";
import { SAMPLE } from "./challenge.ts";

const FORM = { timeLimitMinutes: 30, deadlineDays: 7, readSeconds: 20, questions: [{ text: "Why?", answerSeconds: 120 }], desktopEditors: true };
const firstMessage = (input: unknown) => challengeFormSchema.safeParse(input).error?.issues[0]?.message;

describe("the configuration form", () => {
  it("takes the seed's clocks and questions, coercing numbers from inputs", () => {
    expect(challengeFormSchema.parse({ ...FORM, timeLimitMinutes: "25", questions: [{ text: " Why? ", answerSeconds: "90" }] })).toEqual({ ...FORM, timeLimitMinutes: 25, questions: [{ text: "Why?", answerSeconds: 90 }] });
  });

  it("refuses values outside the limits with a message for the form", () => {
    expect(firstMessage({ ...FORM, timeLimitMinutes: 296 })).toBe("Time limit is 1 minute to 4 h 55 min.");
    expect(firstMessage({ ...FORM, timeLimitMinutes: 0 })).toBe("Time limit is 1 minute to 4 h 55 min.");
    expect(challengeFormSchema.safeParse({ ...FORM, timeLimitMinutes: 295 }).success).toBe(true);
    expect(firstMessage({ ...FORM, deadlineDays: 61 })).toBe("Submission deadline is 1 to 60 days after the invite.");
    expect(firstMessage({ ...FORM, readSeconds: 4 })).toBe("Reading time is 5 to 60 seconds.");
    expect(firstMessage({ ...FORM, questions: [{ text: "Why?", answerSeconds: 29 }] })).toBe("Answer time is 30 to 600 seconds.");
    expect(firstMessage({ ...FORM, questions: [{ text: " ", answerSeconds: 60 }] })).toBe("Every question needs its text.");
    // No questions yet saves: the assessment stays a draft until one exists.
    expect(firstMessage({ ...FORM, questions: [] })).toBeUndefined();
    expect(firstMessage({ ...FORM, questions: Array.from({ length: 13 }, () => ({ text: "Why?", answerSeconds: 60 })) })).toBe("An assessment has 12 questions at most.");
    expect(firstMessage({ ...FORM, title: "Other" })).toMatch(/Unrecognized key/);
  });
});

describe("the JSON file challenge store", () => {
  let dataDir = "";
  let repo: ChallengeRepository;
  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "challenges-test-"));
    repo = createJsonFileChallengeRepository(dataDir);
  });
  afterEach(() => rm(dataDir, { recursive: true, force: true }));

  it("creates a record once, then replaces it only at the expected version", async () => {
    expect(await repo.get("library-loans")).toBeNull();
    expect(await repo.save(SAMPLE, null)).toBe(true);
    expect(await repo.save(SAMPLE, null)).toBe(false);
    const next: Challenge = { ...SAMPLE, timeLimitMinutes: 25, version: 2, updatedAt: "2026-10-24T10:00:00.000Z" };
    expect(await repo.save(next, 3)).toBe(false);
    expect(await repo.save(next, 1)).toBe(true);
    expect((await repo.get("library-loans"))?.timeLimitMinutes).toBe(25);
    expect(await repo.list()).toEqual([next]);
    await expect(repo.get("../etc")).rejects.toThrow(/Refusing a challenge id/);
  });
});

describe("the challenge catalog", () => {
  let dataDir = "";
  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "catalog-test-"));
  });
  afterEach(() => rm(dataDir, { recursive: true, force: true }));

  it("seeds a registered id from its challenge.json on first read and refuses unknown ids", async () => {
    const repo = createJsonFileChallengeRepository(dataDir);
    const catalog = createChallengeCatalog(repo);
    expect(await repo.list()).toEqual([]);
    expect(await catalog.get("library-loans")).toEqual(SAMPLE);
    expect(await repo.list()).toEqual([SAMPLE]);
    await expect(catalog.get("nope")).rejects.toThrow(UnknownChallengeError);
    expect(await catalog.list()).toEqual(CHALLENGE_SEEDS);
    expect(await catalog.choices()).toEqual([{ id: DEFAULT_CHALLENGE_ID, title: "Library Loans" }]);
  });

  it("returns the saved record from then on, not the seed", async () => {
    const catalog = createChallengeCatalog(createJsonFileChallengeRepository(dataDir));
    const current = await catalog.get("library-loans");
    const next: Challenge = { ...current, readSeconds: 15, questions: [{ text: "Why?", answerSeconds: 90 }], version: current.version + 1, updatedAt: "2026-10-24T10:00:00.000Z" };
    expect(await catalog.save(next, current.version)).toBe(true);
    expect(await catalog.save(next, current.version)).toBe(false);
    expect(await catalog.get("library-loans")).toEqual(next);
    expect((await catalog.list())[0]?.readSeconds).toBe(15);
  });

  it("lists with one repository read once the registered ids are stored, and seeds only the missing ones", async () => {
    const repo = createJsonFileChallengeRepository(dataDir);
    const calls = { list: 0, get: 0 };
    const counting: ChallengeRepository = {
      ...repo,
      list: () => {
        calls.list += 1;
        return repo.list();
      },
      get: (id) => {
        calls.get += 1;
        return repo.get(id);
      },
    };
    const catalog = createChallengeCatalog(counting);
    expect(await catalog.list()).toEqual(CHALLENGE_SEEDS);
    expect(calls).toEqual({ list: 1, get: 1 });
    const uploaded: Challenge = { ...SAMPLE, id: "uploaded-one", title: "Uploaded", createdOn: "2026-10-20" };
    expect(await catalog.create(uploaded)).toBe(true);
    expect(await catalog.list()).toEqual([SAMPLE, uploaded]);
    expect(calls).toEqual({ list: 2, get: 1 });
  });

  it("reads a row another request seeded first", async () => {
    const repo = createJsonFileChallengeRepository(dataDir);
    const racing: ChallengeRepository = {
      ...repo,
      save: async (challenge, expectedVersion) => {
        if (expectedVersion === null) await repo.save({ ...challenge, timeLimitMinutes: 20 }, null);
        return repo.save(challenge, expectedVersion);
      },
    };
    expect((await createChallengeCatalog(racing).get("library-loans")).timeLimitMinutes).toBe(20);
  });
});

describe("choices", () => {
  it("lists the default first", () => {
    const other: Challenge = { ...SAMPLE, id: "other", title: "Other" };
    expect(choicesOf([other, SAMPLE])).toEqual([{ id: "library-loans", title: "Library Loans" }, { id: "other", title: "Other" }]);
  });
});

describe("the change line", () => {
  it("names every changed clock and question, and who changed it", () => {
    const after = { ...SAMPLE, timeLimitMinutes: 25, questions: SAMPLE.questions.map((question, index) => (index === 2 ? { ...question, answerSeconds: 180 } : question)) };
    expect(describeChallengeChange(SAMPLE, after, { id: "max", name: "Max" })).toBe("Challenge library-loans: time limit 30 → 25 min; question 3 answer 120 → 180 s (by Max)");
    expect(describeChallengeChange(SAMPLE, SAMPLE, null)).toBe("Challenge library-loans: no changes");
    const shorter = { ...SAMPLE, readSeconds: 10, deadlineDays: 5, questions: [{ text: "New", answerSeconds: 120 }] };
    expect(describeChallengeChange(SAMPLE, shorter, null)).toBe("Challenge library-loans: deadline 7 → 5 days; read time 20 → 10 s; question 1 answer 120 → 120 s; question 1 text changed; question 2 removed; question 3 removed; question 4 removed".replace("question 1 answer 120 → 120 s; ", ""));
  });
});
