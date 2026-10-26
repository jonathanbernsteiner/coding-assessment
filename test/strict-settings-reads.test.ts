import { afterEach, describe, expect, it } from "vitest";
import type { Invite } from "../lib/invite/schema.ts";
import { bootWorkspace, recordWalkthroughEvent, storeRecordingChunk, submitAssessment } from "../lib/services/index.ts";
import { runRecordingRetention } from "../lib/services/retention.ts";
import { createJsonFileSettingsRepository } from "../lib/settings/json-file-repository.ts";
import { loadOrganisationForPage, saveOrganisation } from "../lib/settings/organisation.ts";
import type { SettingsRepository } from "../lib/settings/repository.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { startTakeEvent } from "./walkthrough-helpers.ts";

const YEAR_MS = 366 * 24 * 60 * 60 * 1_000;
const CHUNK = Buffer.from("webm bytes");

/** The same store, except reading `key` fails as a dropped database connection would. */
function unreadable(settings: SettingsRepository, key: string): SettingsRepository {
  return {
    read: async (asked) => {
      if (asked === key) throw new Error("connection reset");
      return settings.read(asked);
    },
    write: (asked, data) => settings.write(asked, data),
  };
}

describe("recording retention reads Settings > Organisation strictly", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  /** A walkthrough recorded a year ago, with one chunk stored. */
  async function oldRecording(): Promise<Invite> {
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    await submitAssessment(ctx.deps, invite.token, "candidate");
    await recordWalkthroughEvent(ctx.deps, invite.token, startTakeEvent(0));
    await storeRecordingChunk(ctx.deps, invite.token, { take: 1, track: "screen", seq: 0 }, CHUNK);
    ctx.clock.advance(YEAR_MS);
    return invite;
  }

  it("deletes nothing when the store cannot be read, though the owner chose Keep", async () => {
    ctx = await createTestContext();
    const settings = createJsonFileSettingsRepository(ctx.dataDir);
    await saveOrganisation(settings, { companyName: "Coding Assessment", contactEmail: "hiring@example.org", retentionMonths: null });
    const { token } = await oldRecording();
    await expect(runRecordingRetention(ctx.deps, unreadable(settings, "organisation"))).rejects.toThrow(/no recording was deleted/);
    expect(await ctx.deps.recordings.listChunks(token)).toHaveLength(1);
    expect((await loadOrganisationForPage(unreadable(settings, "organisation"))).isIntact).toBe(false);
  });

  it("deletes nothing when the stored retention is not a choice", async () => {
    ctx = await createTestContext();
    const settings = createJsonFileSettingsRepository(ctx.dataDir);
    await settings.write("organisation", { companyName: "Coding Assessment", contactEmail: "hiring@example.org", retentionMonths: "keep" });
    const { token } = await oldRecording();
    await expect(runRecordingRetention(ctx.deps, settings)).rejects.toThrow(/no recording was deleted/);
    expect(await ctx.deps.recordings.listChunks(token)).toHaveLength(1);
    expect(await loadOrganisationForPage(settings)).toMatchObject({ isIntact: false, organisation: { companyName: "Coding Assessment", retentionMonths: 6 } });
  });

  it("keeps recordings with Keep and deletes them after the default six months when nothing was saved", async () => {
    ctx = await createTestContext();
    const settings = createJsonFileSettingsRepository(ctx.dataDir);
    const { token } = await oldRecording();
    await saveOrganisation(settings, { companyName: "Coding Assessment", contactEmail: "hiring@example.org", retentionMonths: null });
    expect(await runRecordingRetention(ctx.deps, settings)).toEqual({ checked: 1, deleted: 0, failed: 0 });
    expect(await ctx.deps.recordings.listChunks(token)).toHaveLength(1);
    const fresh = createJsonFileSettingsRepository(`${ctx.dataDir}/never-saved`);
    expect(await loadOrganisationForPage(fresh)).toMatchObject({ isIntact: true });
    expect(await runRecordingRetention(ctx.deps, fresh)).toEqual({ checked: 1, deleted: 1, failed: 0 });
    expect(await ctx.deps.recordings.listChunks(token)).toEqual([]);
  });
});
