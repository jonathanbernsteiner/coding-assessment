import { describe, expect, it } from "vitest";
import { challengeTimeLimitMs, challengeTiming } from "../lib/challenges/clocks.ts";
import { DEFAULT_APP_BASE_URL, loadConfig, snapshotEnvName } from "../lib/config.ts";
import { DEFAULT_TIMING, SAMPLE } from "./challenge.ts";

describe("config", () => {
  it("leaves the clocks to the challenge unless env shortens them", () => {
    const config = loadConfig({});
    expect(config.clocks).toEqual({});
    expect(challengeTimeLimitMs(SAMPLE, config.clocks)).toBe(30 * 60_000);
    expect(config.appBaseUrl).toBe(DEFAULT_APP_BASE_URL);
    expect(config.dataDir).toMatch(/\.data$/);
  });

  it("lets tests shorten the clock in seconds", () => {
    expect(challengeTimeLimitMs(SAMPLE, loadConfig({ TIME_LIMIT_SECONDS: "90" }).clocks)).toBe(90_000);
  });

  it("never stretches a challenge's clock past its own limit, nor past what a sandbox lives", () => {
    expect(challengeTimeLimitMs(SAMPLE, loadConfig({ TIME_LIMIT_SECONDS: "2400" }).clocks)).toBe(30 * 60_000);
    expect(() => loadConfig({ TIME_LIMIT_SECONDS: "17701" })).toThrow(/TIME_LIMIT_SECONDS/);
    expect(() => loadConfig({ TIME_LIMIT_SECONDS: "-1" })).toThrow(/TIME_LIMIT_SECONDS/);
  });

  it("treats empty variables as unset and validates the rest", () => {
    expect(loadConfig({ TIME_LIMIT_SECONDS: "", CRON_SECRET: "" }).cronSecret).toBeUndefined();
    expect(() => loadConfig({ APP_BASE_URL: "not a url" })).toThrow(/APP_BASE_URL/);
    expect(() => loadConfig({ CRON_SECRET: "short" })).toThrow(/CRON_SECRET/);
  });

  it("uses the default walkthrough clocks unless env shortens them", () => {
    expect(challengeTiming(SAMPLE, loadConfig({}).clocks)).toEqual(DEFAULT_TIMING);
    expect(DEFAULT_TIMING).toMatchObject({ breatherMs: 60_000, exploreMs: 60_000, readMs: 20_000 });
    expect(DEFAULT_TIMING.answerMs).toEqual([120_000, 90_000, 120_000, 150_000]);

    const short = challengeTiming(SAMPLE, loadConfig({ WALKTHROUGH_READ_SECONDS: "1", WALKTHROUGH_ANSWER_SECONDS: "3" }).clocks);
    expect(short).toMatchObject({ breatherMs: 60_000, readMs: 1_000 });
    expect(short.answerMs).toEqual(Array(4).fill(3_000));
    expect(() => loadConfig({ WALKTHROUGH_EXPLORE_SECONDS: "0" })).toThrow(/WALKTHROUGH_EXPLORE_SECONDS/);
  });

  it("reads one workspace snapshot per challenge from WORKSPACE_SNAPSHOT_ID_<ID>", () => {
    expect(snapshotEnvName("library-loans")).toBe("WORKSPACE_SNAPSHOT_ID_LIBRARY_LOANS");
    expect(snapshotEnvName("data-pipeline")).toBe("WORKSPACE_SNAPSHOT_ID_DATA_PIPELINE");
    expect(loadConfig({ WORKSPACE_SNAPSHOT_ID_LIBRARY_LOANS: "snap_abc" }).snapshotIds).toEqual({ "library-loans": "snap_abc" });
    expect(loadConfig({ WORKSPACE_SNAPSHOT_ID_LIBRARY_LOANS: "" }).snapshotIds).toEqual({});
    // The old single variable no longer counts: a snapshot belongs to one challenge's repo.
    expect(loadConfig({ WORKSPACE_SNAPSHOT_ID: "snap_old" }).snapshotIds).toEqual({});
  });
});
