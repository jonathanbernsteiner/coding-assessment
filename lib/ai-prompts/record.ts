/** Builds the AiPromptsRecord of a submission from the ai-sessions.tar.gz the workspace packed. */
import { gunzipSync } from "node:zlib";
import { errorMessage } from "../log.ts";
import { MAX_AI_LOG_BYTES, MAX_UNPACKED_ARCHIVE_BYTES, SKIPPED_NOTE_NAME } from "../submission/limits.ts";
import { readTar, type TarEntry } from "../submission/tar.ts";
import { parseSessionFiles } from "./parse/index.ts";
import type { SessionFile } from "./parse/common.ts";
import { AI_PROMPTS_RECORD_VERSION, type AiPromptsRecord, aiPromptsRecordSchema } from "./schema.ts";

export const AI_SESSIONS_ARCHIVE = "ai-sessions.tar.gz";

/** tar stores "./.claude/..." or ".claude/..." depending on how it was called; the parsers expect the latter. */
const stripDot = (path: string) => path.replace(/^\.\//, "");

const tooLarge = (path: string) => `${path}: larger than ${MAX_AI_LOG_BYTES / (1024 * 1024)} MB, not read`;

/** The pack script's note: what it left out (workspace/pack-capped.ts), one unreadable line each. */
function skippedOf(note: TarEntry): readonly string[] {
  const [message = "", ...paths] = note.content.toString("utf8").split("\n").filter((line) => line.trim() !== "");
  return paths.length === 0 ? [`${AI_SESSIONS_ARCHIVE}: ${message}`] : paths.map((path) => tooLarge(stripDot(path)));
}

/**
 * The text files of the archive, unpacked to MAX_UNPACKED_ARCHIVE_BYTES at most and each read only up
 * to MAX_AI_LOG_BYTES; an archive that cannot be opened counts as one
 * unreadable file, and so does each file too large to read.
 */
export function sessionFilesOf(archive: Buffer): { readonly files: readonly SessionFile[]; readonly unreadable: readonly string[] } {
  try {
    const entries = readTar(gunzipSync(archive, { maxOutputLength: MAX_UNPACKED_ARCHIVE_BYTES })).filter((entry) => entry.type === "file");
    const notes = entries.filter((entry) => stripDot(entry.path) === SKIPPED_NOTE_NAME);
    const logs = entries.filter((entry) => stripDot(entry.path) !== SKIPPED_NOTE_NAME);
    const files = logs.filter((entry) => entry.content.length <= MAX_AI_LOG_BYTES).map((entry) => ({ path: stripDot(entry.path), content: entry.content.toString("utf8") }));
    const oversized = logs.filter((entry) => entry.content.length > MAX_AI_LOG_BYTES).map((entry) => tooLarge(stripDot(entry.path)));
    return { files, unreadable: [...notes.flatMap(skippedOf), ...oversized] };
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
