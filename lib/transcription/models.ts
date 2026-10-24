/**
 * Which model transcribes the walkthrough answers. Override with TRANSCRIBE_MODEL without a code
 * change. Checked against developers.openai.com on Oct 23, 2026.
 */

/**
 * The only OpenAI transcription model that returns timestamps (verbose_json segments).
 * Deprecated: OpenAI shuts it down on Feb 26, 2027. Its successor gpt-transcribe returns text
 * only, so moving to it means one segment per answer unless the audio is cut smaller first.
 */
export const DEFAULT_TRANSCRIBE_MODEL = "whisper-1";

/** Models whose transcription endpoint returns segment timestamps. Others yield one segment per answer. */
export const TIMESTAMP_TRANSCRIBE_MODELS: ReadonlySet<string> = new Set(["whisper-1"]);

/** Writes the two or three sentence summary of each answer on the review page (lib/transcription/summaries.ts). */
export const DEFAULT_SUMMARY_MODEL = "gpt-4o-mini";
