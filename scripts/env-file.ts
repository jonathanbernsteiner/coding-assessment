/** Writes variables into a dotenv file, replacing their old lines and leaving every other line as it was. */
import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";

const NAME = /^[A-Z][A-Z0-9_]*$/;
/** Values the scripts write: no quotes, spaces, newlines or comment marks, so no dotenv escaping is ever needed. */
const valueSchema = z.string().regex(/^[\w@.+:/-]+$/, "unsafe characters for a .env value");

const lineName = (line: string) => /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=/.exec(line)?.[1] ?? null;

/** The file's text with `vars` set: an existing line is replaced in place, a new one appended under `comment`. */
export function withEnvVars(text: string, vars: Readonly<Record<string, string>>, comment: string): string {
  const entries = Object.entries(vars).map(([name, value]) => {
    if (!NAME.test(name)) throw new Error(`Not an env variable name: ${name}`);
    return [name, valueSchema.parse(value)] as const;
  });
  const lines = text.split("\n");
  const replaced = lines.map((line) => {
    const entry = entries.find(([name]) => name === lineName(line));
    return entry === undefined ? line : `${entry[0]}=${entry[1]}`;
  });
  const missing = entries.filter(([name]) => !lines.some((line) => lineName(line) === name));
  if (missing.length === 0) return replaced.join("\n");
  const body = replaced.join("\n").replace(/\n*$/, "");
  const block = [`# ${comment}`, ...missing.map(([name, value]) => `${name}=${value}`)].join("\n");
  return `${body === "" ? "" : `${body}\n\n`}${block}\n`;
}

/** Reads the file (a missing one counts as empty), sets the variables and writes it back. */
export async function setEnvVars(path: string, vars: Readonly<Record<string, string>>, comment: string): Promise<void> {
  const text = await readFile(path, "utf8").catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return "";
    throw error;
  });
  await writeFile(path, withEnvVars(text, vars, comment), { mode: 0o600 });
}
