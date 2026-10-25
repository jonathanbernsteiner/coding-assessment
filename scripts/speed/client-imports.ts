/**
 * Lists the Node-only and heavy modules a client component ("use client") pulls into the browser
 * bundle through its imports, with one import chain each. Server action files ("use server") and
 * type-only imports are boundaries. Exit code 1 when a node: module is reachable, so the check can gate a commit.
 *
 *   node scripts/speed/client-imports.ts
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const FOLDERS = ["components", "lib", "app", "challenges", "workspace"];
const HEAVY_PACKAGES = new Set(["@supabase/supabase-js", "openai", "@vercel/sandbox", "react-markdown", "remark-gfm", "zod"]);
const IMPORT = /^\s*import\s+(?!type\s)[^;]*?from\s+"([^"]+)"|^\s*import\s+"([^"]+)"/gm;
const DIRECTIVE_WINDOW = 200;

function sourceFiles(folder: string): readonly string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

const files = FOLDERS.flatMap(sourceFiles);
const source = new Map(files.map((file) => [file, readFileSync(file, "utf8")] as const));
const hasDirective = (file: string, directive: string) => (source.get(file) ?? "").slice(0, DIRECTIVE_WINDOW).includes(directive);
const serverOnly = new Set(files.filter((file) => hasDirective(file, '"use server"')));

function resolveLocal(from: string, specifier: string): string | null {
  const path = normalize(join(dirname(from), specifier));
  if (source.has(path)) return path;
  return source.has(`${path}.ts`) ? `${path}.ts` : null;
}

const specifiersOf = (file: string) => [...(source.get(file) ?? "").matchAll(IMPORT)].map((match) => match[1] ?? match[2] ?? "");
const nodeModulesOf = (file: string) => specifiersOf(file).filter((specifier) => specifier.startsWith("node:"));
function dependenciesOf(file: string): readonly string[] {
  return specifiersOf(file).flatMap((specifier) => {
    if (HEAVY_PACKAGES.has(specifier)) return [`npm:${specifier}`];
    if (!specifier.startsWith(".")) return [];
    const resolved = resolveLocal(file, specifier);
    return resolved === null || serverOnly.has(resolved) ? [] : [resolved];
  });
}

/** Breadth first, so the chain shown is the shortest. */
function chainTo(start: string, target: string): readonly string[] {
  const queue: (readonly string[])[] = [[start]];
  const seen = new Set([start]);
  for (let chain = queue.shift(); chain !== undefined; chain = queue.shift()) {
    const last = chain[chain.length - 1] ?? start;
    if (last === target) return chain;
    for (const next of dependenciesOf(last)) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push([...chain, next]);
      }
    }
  }
  return [start];
}

function reachable(start: string): ReadonlySet<string> {
  const seen = new Set<string>();
  const stack = [start];
  for (let file = stack.pop(); file !== undefined; file = stack.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    stack.push(...dependenciesOf(file));
  }
  return seen;
}

const clients = files.filter((file) => hasDirective(file, '"use client"'));
const hits = new Map<string, readonly string[]>();
for (const client of clients) {
  for (const module of reachable(client)) {
    if (module.startsWith("npm:") || nodeModulesOf(module).length > 0) hits.set(module, [...(hits.get(module) ?? []), client]);
  }
}
const sorted = [...hits.entries()].toSorted((a, b) => b[1].length - a[1].length);
for (const [module, importers] of sorted) {
  const label = module.startsWith("npm:") ? module : `${module} (${nodeModulesOf(module).join(", ")})`;
  console.log(`${String(importers.length).padStart(3)}  ${label}`);
  console.log(`       ${chainTo(importers[0] ?? "", module).join(" -> ")}`);
}
const nodeHits = sorted.filter(([module]) => !module.startsWith("npm:"));
console.log(nodeHits.length === 0 ? "\nNo node: module reaches a client component." : `\n${nodeHits.length} node: module(s) reach client components.`);
process.exitCode = nodeHits.length === 0 ? 0 : 1;
