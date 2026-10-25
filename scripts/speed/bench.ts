/**
 * Fetches every target page a few times in a row and prints a markdown table: status, TTFB and total
 * time (first request, then the median of the warm ones), HTML bytes and, when the server's log is
 * given (a local `next start` with STORAGE_DEBUG=1), the Supabase round trips one request makes.
 *
 *   node scripts/speed/bench.ts --base http://localhost:3101 --cookie-file cookie.txt --targets targets.json \
 *     [--runs 5] [--bypass <VERCEL_AUTOMATION_BYPASS_SECRET>] [--server-log server.log] [--out table.md]
 */
import { readFile, stat, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { z } from "zod";

const targetSchema = z.array(z.object({ label: z.string(), path: z.string() }));
const DEFAULT_RUNS = 5;
const SUPABASE_LINE = /^\[supabase\] (\d+)ms /gm;

interface Sample {
  readonly status: number;
  readonly ttfbMs: number;
  readonly totalMs: number;
  readonly bytes: number;
  readonly calls: number;
  readonly callMs: number;
  /** The page's client JavaScript, uncompressed and gzipped, summed over its script tags. */
  readonly js: { readonly raw: number; readonly gzip: number };
}

const SCRIPT_SRC = /<script[^>]+src="([^"]+)"/g;

/** Downloads each script once and remembers its sizes. */
function scriptSizes(base: string, bypass: string | undefined) {
  const known = new Map<string, Promise<{ raw: number; gzip: number }>>();
  const fetchOne = async (src: string) => {
    const headers: Record<string, string> = bypass === undefined ? {} : { "x-vercel-protection-bypass": bypass };
    const response = await fetch(src.startsWith("http") ? src : `${base}${src}`, { headers });
    const body = Buffer.from(await response.arrayBuffer());
    return { raw: body.byteLength, gzip: gzipSync(body).byteLength };
  };
  return async (html: string) => {
    const sources = [...new Set([...html.matchAll(SCRIPT_SRC)].map((match) => match[1]!))];
    const sizes = await Promise.all(sources.map((src) => known.get(src) ?? known.set(src, fetchOne(src)).get(src)!));
    return sizes.reduce((sum, size) => ({ raw: sum.raw + size.raw, gzip: sum.gzip + size.gzip }), { raw: 0, gzip: 0 });
  };
}

interface Options {
  readonly base: string;
  readonly cookie: string;
  readonly runs: number;
  readonly bypass: string | undefined;
  readonly serverLog: string | undefined;
}

/** The server log grows between requests; the new part belongs to the request just made. */
async function logReader(path: string | undefined) {
  let offset = path === undefined ? 0 : (await stat(path)).size;
  return async (): Promise<{ readonly calls: number; readonly callMs: number }> => {
    if (path === undefined) return { calls: 0, callMs: 0 };
    const text = (await readFile(path, "utf8")).slice(offset);
    offset += Buffer.byteLength(text);
    const durations = [...text.matchAll(SUPABASE_LINE)].map((match) => Number(match[1]));
    return { calls: durations.length, callMs: durations.reduce((sum, ms) => sum + ms, 0) };
  };
}

type SizeOf = (html: string) => Promise<{ raw: number; gzip: number }>;

async function sample(options: Options, path: string, readLog: () => Promise<{ calls: number; callMs: number }>, sizeOf: SizeOf): Promise<Sample> {
  const headers: Record<string, string> = { cookie: options.cookie, accept: "text/html" };
  if (options.bypass !== undefined) headers["x-vercel-protection-bypass"] = options.bypass;
  const started = performance.now();
  const response = await fetch(`${options.base}${path}`, { headers, redirect: "manual" });
  const ttfbMs = performance.now() - started;
  const body = Buffer.from(await response.arrayBuffer());
  const totalMs = performance.now() - started;
  // The server logs a call when its response has arrived; give the last lines a moment to land.
  await new Promise((resolve) => setTimeout(resolve, 150));
  const { calls, callMs } = await readLog();
  const js = await sizeOf(body.toString("utf8"));
  return { status: response.status, ttfbMs, totalMs, bytes: body.byteLength, calls, callMs, js };
}

const median = (values: readonly number[]) => {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};
const ms = (value: number) => `${Math.round(value)}`;
const kb = (bytes: number) => `${(bytes / 1024).toFixed(0)} KB`;

function row(label: string, samples: readonly Sample[]): string {
  const [first, ...warm] = samples;
  if (first === undefined) return `| ${label} | — |`;
  const pool = warm.length === 0 ? [first] : warm;
  const statuses = [...new Set(samples.map((item) => item.status))].join("/");
  const calls = [...new Set(samples.map((item) => item.calls))].join("/");
  return `| ${label} | ${statuses} | ${ms(first.ttfbMs)} | ${ms(first.totalMs)} | ${ms(median(pool.map((item) => item.ttfbMs)))} | ${ms(median(pool.map((item) => item.totalMs)))} | ${kb(first.bytes)} | ${kb(first.js.gzip)} (${kb(first.js.raw)}) | ${calls} | ${ms(median(samples.map((item) => item.callMs)))} |`;
}

const HEADER = [
  "| Page | Status | First TTFB ms | First total ms | Warm TTFB ms (median) | Warm total ms (median) | HTML | JS gzip (raw) | Supabase calls | Supabase ms (sum) |",
  "|---|---|---|---|---|---|---|---|---|---|",
];

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      base: { type: "string" },
      "cookie-file": { type: "string" },
      targets: { type: "string" },
      runs: { type: "string" },
      bypass: { type: "string" },
      "server-log": { type: "string" },
      out: { type: "string" },
    },
  });
  if (values.base === undefined || values["cookie-file"] === undefined || values.targets === undefined) throw new Error("--base, --cookie-file and --targets are required");
  const options: Options = {
    base: values.base.replace(/\/$/, ""),
    cookie: (await readFile(values["cookie-file"], "utf8")).trim(),
    runs: values.runs === undefined ? DEFAULT_RUNS : Number(values.runs),
    bypass: values.bypass,
    serverLog: values["server-log"],
  };
  const targets = targetSchema.parse(JSON.parse(await readFile(values.targets, "utf8")));
  const readLog = await logReader(options.serverLog);
  const sizeOf = scriptSizes(options.base, options.bypass);
  const lines = [...HEADER];
  for (const target of targets) {
    const samples: Sample[] = [];
    for (let run = 0; run < options.runs; run += 1) samples.push(await sample(options, target.path, readLog, sizeOf));
    const line = row(target.label, samples);
    console.log(line);
    lines.push(line);
  }
  if (values.out !== undefined) await writeFile(values.out, `${lines.join("\n")}\n`);
}

await main();
