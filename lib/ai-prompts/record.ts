/** Builds the AiPromptsRecord of a submission from the ai-sessions.tar.gz the workspace packed. */
import { gunzipSync } from "node:zlib";
import { errorMessage } from "../log.ts";
import { readTar } from "../submission/tar.ts";
import { parseSessionFiles } from "./parse/index.ts";
import type { SessionFile } from "./parse/common.ts";
import { AI_PROMPTS_RECORD_VERSION, type AiPromptsRecord, aiPromptsRecordSchema } from "./schema.ts";

export const AI_SESSIONS_ARCHIVE = "ai-sessions.tar.gz";

/** tar stores "./.claude/..." or ".claude/..." depending on how it was called; the parsers expect the latter. */
const stripDot = (path: string) => path.replace(/^\.\//, "");

/** The text files of the archive; an archive that cannot be opened counts as one unreadable file. */
export function sessionFilesOf(archive: Buffer): { readonly files: readonly SessionFile[]; readonly unreadable: readonly string[] } {
  try {
    const files = readTar(gunzipSync(archive))
      .filter((entry) => entry.type === "file")
      .map((entry) => ({ path: stripDot(entry.path), content: entry.content.toString("utf8") }));
    return { files, unreadable: [] };
  } catch (error: unknown) {
    return { files: [], unreadable: [`${AI_SESSIONS_ARCHIVE}: ${errorMessage(error)}`] };
  }
}

/** An empty record: the candidate used no tool, or nothing could be packed. */
export function emptyAiPromptsRecord(token: string, collectedAt: Date, unreadable: readonly string[] = []): AiPromptsRecord {
  return aiPromptsRecordSchema.parse({ version: AI_PROMPTS_RECORD_VERSION, token, collectedAt: collectedAt.toISOString(), sessions: [], unreadable });
}

/** Every conversation in the archive as one record; null archive means no session file existed in the workspace. */
export function buildAiPromptsRecord(token: string, archive: Buffer | null, collectedAt: Date): AiPromptsRecord {
  if (archive === null) return emptyAiPromptsRecord(token, collectedAt);
  const opened = sessionFilesOf(archive);
  const parsed = parseSessionFiles(opened.files);
  return aiPromptsRecordSchema.parse({
    version: AI_PROMPTS_RECORD_VERSION,
    token,
    collectedAt: collectedAt.toISOString(),
    sessions: parsed.sessions,
    unreadable: [...opened.unreadable, ...parsed.unreadable],
  });
}
