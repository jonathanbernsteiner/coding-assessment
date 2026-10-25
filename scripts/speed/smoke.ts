/**
 * Opens the main pages in a real browser on a deployment, waits for them to settle, and reports
 * console errors, page errors and failed requests, with a screenshot each (test-results/speed).
 *
 *   node scripts/speed/smoke.ts --base <url> --cookie-file cookie.txt --targets targets.json [--bypass <secret>] [--shots test-results/speed]
 */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { z } from "zod";

const targetSchema = z.array(z.object({ label: z.string(), path: z.string() }));
const VIEWPORT = { width: 1400, height: 800 };
const SETTLE_MS = 800;
const SKIPPED = /^Candidate:/;

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { base: { type: "string" }, "cookie-file": { type: "string" }, targets: { type: "string" }, bypass: { type: "string" }, shots: { type: "string" } } });
  if (values.base === undefined || values["cookie-file"] === undefined || values.targets === undefined) throw new Error("--base, --cookie-file and --targets are required");
  const base = values.base.replace(/\/$/, "");
  const [name, value] = (await readFile(values["cookie-file"], "utf8")).trim().split("=");
  const targets = targetSchema.parse(JSON.parse(await readFile(values.targets, "utf8"))).filter((target) => !SKIPPED.test(target.label));
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: VIEWPORT, extraHTTPHeaders: values.bypass === undefined ? {} : { "x-vercel-protection-bypass": values.bypass } });
  await context.addCookies([{ name: name ?? "", value: value ?? "", url: base }]);
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text().slice(0, 200)}`);
  });
  page.on("pageerror", (error) => problems.push(`page error: ${error.message.slice(0, 200)}`));
  page.on("requestfailed", (request) => problems.push(`request failed: ${request.url().slice(0, 120)} ${request.failure()?.errorText ?? ""}`));
  const results: string[] = [];
  for (const [index, target] of targets.entries()) {
    const before = problems.length;
    const started = performance.now();
    const response = await page.goto(`${base}${target.path}`, { waitUntil: "load" });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await page.waitForTimeout(SETTLE_MS);
    const loadMs = Math.round(performance.now() - started);
    const slug = `${String(index + 1).padStart(2, "0")}-${target.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    await page.screenshot({ path: `${values.shots ?? "test-results/speed"}/${slug}.png`, fullPage: false });
    const found = problems.slice(before);
    results.push(`| ${target.label} | ${response?.status() ?? "—"} | ${loadMs} | ${found.length === 0 ? "none" : found.join("; ")} |`);
  }
  await browser.close();
  console.log("| Page | Status | Load + idle ms | Problems |\n|---|---|---|---|");
  console.log(results.join("\n"));
}

await main();
