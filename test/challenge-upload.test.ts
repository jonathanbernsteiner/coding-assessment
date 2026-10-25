/** New challenge from a zip: the record's defaults, the stored archive, the starter seam, and the list with uploads. */
import { describe, expect, it } from "vitest";
import { challengeCards, matchesCardSearch } from "../lib/challenges/catalog.ts";
import { choicesOf } from "../lib/challenges/registry.ts";
import { starterFilesOf } from "../lib/challenges/starter-files.ts";
import { createStarterSource } from "../lib/challenges/starter-source.ts";
import { createChallengeFromUpload, newChallengeRecord, titleOf, UPLOAD_MESSAGES } from "../lib/services/challenge-upload.ts";
import { createTestContext, START } from "./helpers.ts";
import { starterZip, storedZip } from "./zip-helpers.ts";

const ROLE = "Software Engineer";
const upload = (ctx: Awaited<ReturnType<typeof createTestContext>>, zip: Buffer, fileName: string = "my-challenge.zip") =>
  createChallengeFromUpload({ challenges: ctx.deps.challenges, roles: ctx.roles, artifacts: ctx.deps.artifacts, now: ctx.clock.now }, { zip, fileName, roleTitle: ROLE });

describe("New challenge from a zip", () => {
  it("creates the record with the defaults, the archive stored, the image pending and no questions", async () => {
    const ctx = await createTestContext();
    try {
      const challenge = await upload(ctx, starterZip("Library Loans v2"), "upload.zip");
      expect(challenge).toMatchObject({
        id: "library-loans-v2",
        title: "Library Loans v2",
        role: ROLE,
        createdOn: START.toISOString().slice(0, 10),
        timeLimitMinutes: 30,
        deadlineDays: 7,
        readSeconds: 20,
        readme: "README.md",
        questions: [],
        version: 1,
        snapshotState: "pending",
        snapshotId: null,
        archivedAt: null,
        starterArchive: { key: "starters/library-loans-v2/starter.zip", root: "Library Loans v2/" },
      });
      expect(await ctx.deps.challenges.get("library-loans-v2")).toEqual(challenge);
      expect(await ctx.deps.artifacts.getStarter("library-loans-v2")).toEqual(starterZip("Library Loans v2"));
      const files = await starterFilesOf(challenge, createStarterSource(ctx.deps.artifacts));
      expect(files.map((file) => file.path)).toEqual(["app/main.py", "pyproject.toml", "README.md", "scripts/run.sh"]);
    } finally {
      await ctx.cleanup();
    }
  });

  it("takes the next free id when the slug is taken, a typed title, and the file name when the README is at the root", async () => {
    const ctx = await createTestContext();
    try {
      // A second "Library Loans" is refused; with its own title the id follows the title.
      await expect(upload(ctx, starterZip("library-loans"))).rejects.toThrow(UPLOAD_MESSAGES.titleTaken("Library loans"));
      const second = await createChallengeFromUpload({ challenges: ctx.deps.challenges, roles: ctx.roles, artifacts: ctx.deps.artifacts, now: ctx.clock.now }, { zip: starterZip("library-loans"), fileName: "library-loans.zip", roleTitle: ROLE, title: " Library Loans v2 " });
      expect(second).toMatchObject({ id: "library-loans-v2", title: "Library Loans v2" });
      await expect(createChallengeFromUpload({ challenges: ctx.deps.challenges, roles: ctx.roles, artifacts: ctx.deps.artifacts, now: ctx.clock.now }, { zip: starterZip("x"), fileName: "x.zip", roleTitle: ROLE, title: "LIBRARY LOANS V2" })).rejects.toThrow(/exists already/);
      const flat = await upload(ctx, starterZip(""), "Take Home.zip");
      expect(flat).toMatchObject({ id: "take-home", title: "Take Home", starterArchive: { root: "" } });
    } finally {
      await ctx.cleanup();
    }
  });

  it("refuses a bad zip or an unlisted role before anything is stored", async () => {
    const ctx = await createTestContext();
    try {
      await expect(upload(ctx, storedZip([{ name: "x.txt", content: "x" }]))).rejects.toThrow(/README\.md/);
      await expect(createChallengeFromUpload({ challenges: ctx.deps.challenges, roles: ctx.roles, artifacts: ctx.deps.artifacts, now: ctx.clock.now }, { zip: starterZip(), fileName: "a.zip", roleTitle: "CEO" })).rejects.toThrow(UPLOAD_MESSAGES.role);
      await expect(createChallengeFromUpload({ challenges: ctx.deps.challenges, roles: ctx.roles, artifacts: ctx.deps.artifacts, now: ctx.clock.now }, { zip: starterZip(), fileName: "a.tar", roleTitle: ROLE })).rejects.toThrow(UPLOAD_MESSAGES.fileName);
      expect((await ctx.deps.challenges.list()).map((challenge) => challenge.id)).toEqual(["library-loans"]);
    } finally {
      await ctx.cleanup();
    }
  });

  it("lists uploads after the registered challenges and leaves archived ones out of the choices", async () => {
    const ctx = await createTestContext();
    try {
      const uploaded = await upload(ctx, starterZip("other"));
      const list = await ctx.deps.challenges.list();
      expect(list.map((challenge) => challenge.id)).toEqual(["library-loans", "other"]);
      const [, card] = challengeCards(list, []);
      expect(card).toMatchObject({ id: "other", title: "Other", team: "Engineering", isArchived: false, inviteCount: 0 });
      expect(matchesCardSearch(card!, "OTH")).toBe(true);
      expect(matchesCardSearch(card!, "engineering")).toBe(true);
      expect(matchesCardSearch(card!, "nope")).toBe(false);
      const archived = { ...uploaded, archivedAt: ctx.clock.now().toISOString(), version: 2 };
      expect(await ctx.deps.challenges.save(archived, 1)).toBe(true);
      expect(choicesOf(await ctx.deps.challenges.list())).toEqual([{ id: "library-loans", title: "Library Loans" }]);
      expect(challengeCards(await ctx.deps.challenges.list(), [])[1]?.isArchived).toBe(true);
      await ctx.deps.challenges.delete("other");
      expect((await ctx.deps.challenges.list()).map((challenge) => challenge.id)).toEqual(["library-loans"]);
    } finally {
      await ctx.cleanup();
    }
  });

  it("names the title and makes the record pure", () => {
    expect(titleOf("my_take-home", "x.zip")).toBe("My take home");
    expect(titleOf(null, "Library Loans.zip")).toBe("Library Loans");
    expect(titleOf(null, "---.zip")).toBe("Assessment");
    const record = newChallengeRecord("x", "X", ROLE, null, START);
    expect(record.transcriptionHint).toMatch(/X challenge/);
  });
});
