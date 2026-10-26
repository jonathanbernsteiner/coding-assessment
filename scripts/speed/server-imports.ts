/**
 * Fails when an admin or candidate page (a page.tsx or layout.tsx under app/r or app/c) loads the
 * transcription stack's OpenAI client at module load, with the import chain. The review page did once: every cold start of its function then parsed the client. Routes, server actions and
 * `import()` inside a function are fine: they load it when they run.
 *
 *   node scripts/speed/server-imports.ts
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const PAGE_FOLDERS = ["app/r", "app/c"];
const PAGE_FILES = new Set(["page.tsx", "layout.tsx"]);
const HEAVY_PACKAGES = new Set(["openai"]);
const IMPORT = /^\s*(?:import|export)\s+(?!type\s)[^;]*?from\s+"([^"]+)"|^\s*import\s+"([^"]+)"/gm;
const DIRECTIVE_WINDOW = 200;

function filesIn(folder: string): readonly string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesIn(path) : [path];
  });
}

const read = (file: string) => readFileSync(file, "utf8");
const isBoundary = (file: string) => {
  const head = read(file).slice(0, DIRECTIVE_WINDOW);
  return head.includes('"use client"') || head.includes('"use server"');
};

function resolveLocal(from: string, specifier: string): string | null {
  const path = normalize(join(dirname(from), specifier));
  return [path, `${path}.ts`, `${path}.tsx`].find((candidate) => existsSync(candidate) && statSync(candidate).isFile()) ?? null;
}

function dependenciesOf(file: string): readonly string[] {
  return [...read(file).matchAll(IMPORT)].flatMap((match) => {
    const specifier = match[1] ?? match[2] ?? "";
    if (HEAVY_PACKAGES.has(specifier)) return [`npm:${specifier}`];
    if (!specifier.startsWith(".")) return [];
    const resolved = resolveLocal(file, specifier);
    return resolved === null || isBoundary(resolved) ? [] : [resolved];
  });
}

/** The shortest chain from the page to a heavy package, or null when none is reached. */
function chainToHeavy(page: string): readonly string[] | null {
  const queue: (readonly string[])[] = [[page]];
  const seen = new Set([page]);
  for (let chain = queue.shift(); chain !== undefined; chain = queue.shift()) {
    const last = chain[chain.length - 1] ?? page;
    if (last.startsWith("npm:")) return chain;
    for (const next of dependenciesOf(last)) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([...chain, next]);
    }
  }
  return null;
}

const pages = PAGE_FOLDERS.flatMap(filesIn).filter((file) => PAGE_FILES.has(file.split("/").at(-1) ?? ""));
const hits = pages.flatMap((page) => {
  const chain = chainToHeavy(page);
  return chain === null ? [] : [chain];
});
for (const chain of hits) console.log(chain.join(" -> "));
console.log(hits.length === 0 ? `No page or layout of ${pages.length} loads ${[...HEAVY_PACKAGES].join(", ")}.` : `\n${hits.length} page(s) load ${[...HEAVY_PACKAGES].join(", ")} at module load.`);
process.exitCode = hits.length === 0 ? 0 : 1;
