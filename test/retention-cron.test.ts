/** The retention rule and its daily Vercel Cron. */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { RECORDING_RETENTION_MONTHS } from "../lib/walkthrough/retention.ts";

describe("retention", () => {
  const cronsSchema = z.object({ crons: z.array(z.object({ path: z.string(), schedule: z.string() })) });
  /** "M H * * *": once a day at a fixed minute and hour. */
  const DAILY = /^(\d|[1-5]\d) (\d|1\d|2[0-3]) \* \* \*$/;

  it("is scheduled daily by Vercel Cron, on a route that exists", () => {
    const { crons } = cronsSchema.parse(JSON.parse(readFileSync("vercel.json", "utf8")));
    const retention = crons.filter((cron) => cron.path === "/api/cron/retention");
    expect(retention).toHaveLength(1);
    expect(retention[0]?.schedule).toMatch(DAILY);
    expect(existsSync("app/api/cron/retention/route.ts")).toBe(true);
    expect(readFileSync("app/api/cron/retention/route.ts", "utf8")).toMatch(/export async function GET/);
  });

  it("deletes videos six months after recording", () => {
    expect(RECORDING_RETENTION_MONTHS).toBe(6);
  });
});
