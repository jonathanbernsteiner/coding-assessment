import { join } from "node:path";
import { z } from "zod";
import { TASK_MINUTES } from "../workspace/config.ts";
import { DEFAULT_TRANSCRIBE_MODEL } from "./transcription/models.ts";
import { MINUTE_MS, SECOND_MS } from "./invite/timer.ts";
import { DEFAULT_TIMING, type WalkthroughTiming } from "./walkthrough/timing.ts";

/** The assessment clock. Same as the challenge's task length, which also sizes the sandbox timeout. */
export const DEFAULT_TIME_LIMIT_MS = TASK_MINUTES * MINUTE_MS;
const MAX_TIME_LIMIT_SECONDS = DEFAULT_TIME_LIMIT_MS / SECOND_MS;
const MIN_CRON_SECRET_LENGTH = 16;
export const DEFAULT_APP_BASE_URL = "http://localhost:3000";
const DATA_DIR_NAME = ".data";
/** Walkthrough clocks can only be shortened through env, never stretched past ten minutes. */
const MAX_WALKTHROUGH_SECONDS = 600;
const MIN_REVIEWER_PASSWORD_LENGTH = 12;
const DEFAULT_FFMPEG_PATH = "ffmpeg";
const DEFAULT_FFPROBE_PATH = "ffprobe";
export const STORAGE_BACKENDS = ["local", "supabase"] as const;
export const MEDIA_TOOL_HOSTS = ["local", "sandbox"] as const;

/** Unset and empty variables both count as missing. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());
const walkthroughSeconds = () => optional(z.coerce.number().int().positive().max(MAX_WALKTHROUGH_SECONDS));

const envSchema = z.object({
  /** Shorter clock for tests. Capped at the default so the sandbox always outlives the clock. */
  TIME_LIMIT_SECONDS: optional(z.coerce.number().int().positive().max(MAX_TIME_LIMIT_SECONDS)),
  /** Folder of the local JSON invite store and submission files. */
  DATA_DIR: optional(z.string()),
  APP_BASE_URL: optional(z.url()),
  /** Boot workspaces from a prepared snapshot (scripts/spike.ts shows how to make one). */
  WORKSPACE_SNAPSHOT_ID: optional(z.string()),
  /** Bearer token the auto-submit cron route expects (Vercel Cron sends CRON_SECRET). */
  CRON_SECRET: optional(z.string().min(MIN_CRON_SECRET_LENGTH)),
  /** Shorter walkthrough clocks for tests: breather, explore, read time, and one answer time for every question. */
  WALKTHROUGH_BREATHER_SECONDS: walkthroughSeconds(),
  WALKTHROUGH_EXPLORE_SECONDS: walkthroughSeconds(),
  WALKTHROUGH_READ_SECONDS: walkthroughSeconds(),
  WALKTHROUGH_ANSWER_SECONDS: walkthroughSeconds(),
  /** One shared password for the reviewer pages under /r. Unset keeps them closed. */
  REVIEWER_PASSWORD: optional(z.string().min(MIN_REVIEWER_PASSWORD_LENGTH)),
  /** Overrides DEFAULT_TRANSCRIBE_MODEL in lib/transcription/models.ts. */
  TRANSCRIBE_MODEL: optional(z.string().min(1)),
  /** ffmpeg and ffprobe cut the answer clips; both default to the ones on PATH. */
  FFMPEG_PATH: optional(z.string().min(1)),
  FFPROBE_PATH: optional(z.string().min(1)),
  /** Where ffmpeg runs: on this machine (default) or in a Vercel Sandbox (hosting). */
  MEDIA_TOOLS: optional(z.enum(MEDIA_TOOL_HOSTS)),
  /** Media sandbox snapshot with ffmpeg installed (pnpm snapshots); without it, every job installs ffmpeg first. */
  MEDIA_SNAPSHOT_ID: optional(z.string().min(1)),
  /** local (default): files under DATA_DIR. supabase: Postgres tables and the private bucket. */
  STORAGE_BACKEND: optional(z.enum(STORAGE_BACKENDS)),
  SUPABASE_URL: optional(z.url()),
  SUPABASE_SERVICE_ROLE_KEY: optional(z.string().min(1)),
});
type EnvVars = z.infer<typeof envSchema>;

const msOr = (seconds: number | undefined, fallbackMs: number) => (seconds === undefined ? fallbackMs : seconds * SECOND_MS);

function walkthroughTiming(vars: EnvVars): WalkthroughTiming {
  const answerSeconds = vars.WALKTHROUGH_ANSWER_SECONDS;
  return {
    breatherMs: msOr(vars.WALKTHROUGH_BREATHER_SECONDS, DEFAULT_TIMING.breatherMs),
    exploreMs: msOr(vars.WALKTHROUGH_EXPLORE_SECONDS, DEFAULT_TIMING.exploreMs),
    readMs: msOr(vars.WALKTHROUGH_READ_SECONDS, DEFAULT_TIMING.readMs),
    answerMs: DEFAULT_TIMING.answerMs.map((ms) => msOr(answerSeconds, ms)),
  };
}

/** Model choice and media tools for transcription. The OpenAI key is read by lib/model-access only. */
export interface TranscriptionConfig {
  readonly transcribeModel: string;
  readonly ffmpegPath: string;
  readonly ffprobePath: string;
  readonly mediaTools: (typeof MEDIA_TOOL_HOSTS)[number];
  readonly mediaSnapshotId: string | undefined;
}

export type StorageConfig =
  | { readonly backend: "local"; readonly dataDir: string }
  | { readonly backend: "supabase"; readonly url: string; readonly serviceRoleKey: string };

export interface AppConfig {
  readonly timeLimitMs: number;
  readonly dataDir: string;
  readonly appBaseUrl: string;
  readonly snapshotId: string | undefined;
  readonly cronSecret: string | undefined;
  readonly walkthrough: WalkthroughTiming;
  readonly reviewerPassword: string | undefined;
  readonly transcription: TranscriptionConfig;
  readonly storage: StorageConfig;
}

function transcriptionConfig(vars: EnvVars): TranscriptionConfig {
  return {
    transcribeModel: vars.TRANSCRIBE_MODEL ?? DEFAULT_TRANSCRIBE_MODEL,
    ffmpegPath: vars.FFMPEG_PATH ?? DEFAULT_FFMPEG_PATH,
    ffprobePath: vars.FFPROBE_PATH ?? DEFAULT_FFPROBE_PATH,
    mediaTools: vars.MEDIA_TOOLS ?? "local",
    mediaSnapshotId: vars.MEDIA_SNAPSHOT_ID,
  };
}

function storageConfig(vars: EnvVars, dataDir: string): StorageConfig {
  if (vars.STORAGE_BACKEND !== "supabase") return { backend: "local", dataDir };
  if (vars.SUPABASE_URL === undefined || vars.SUPABASE_SERVICE_ROLE_KEY === undefined) {
    throw new Error("Invalid environment: STORAGE_BACKEND=supabase needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  }
  return { backend: "supabase", url: vars.SUPABASE_URL, serviceRoleKey: vars.SUPABASE_SERVICE_ROLE_KEY };
}

export function loadConfig(env: Readonly<Record<string, string | undefined>> = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Invalid environment: ${problems.join("; ")}`);
  }
  const vars = parsed.data;
  const dataDir = vars.DATA_DIR ?? join(process.cwd(), DATA_DIR_NAME);
  return {
    timeLimitMs: vars.TIME_LIMIT_SECONDS === undefined ? DEFAULT_TIME_LIMIT_MS : vars.TIME_LIMIT_SECONDS * SECOND_MS,
    dataDir,
    appBaseUrl: vars.APP_BASE_URL ?? DEFAULT_APP_BASE_URL,
    snapshotId: vars.WORKSPACE_SNAPSHOT_ID,
    cronSecret: vars.CRON_SECRET,
    walkthrough: walkthroughTiming(vars),
    reviewerPassword: vars.REVIEWER_PASSWORD,
    transcription: transcriptionConfig(vars),
    storage: storageConfig(vars, dataDir),
  };
}
