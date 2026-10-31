import { join } from "node:path";
import { z } from "zod";
import type { ClockOverrides } from "./challenges/clocks.ts";
import { REGISTERED_CHALLENGE_IDS } from "./challenges/registry.ts";
import { MAX_TIME_LIMIT_MINUTES } from "./challenges/schema.ts";
import { DEFAULT_TRANSCRIBE_MODEL } from "./transcription/models.ts";
import { SECOND_MS } from "./invite/timer.ts";

const SECONDS_PER_MINUTE = 60;
const MAX_TIME_LIMIT_SECONDS = MAX_TIME_LIMIT_MINUTES * SECONDS_PER_MINUTE;
/** Each challenge boots from its own workspace snapshot: WORKSPACE_SNAPSHOT_ID_LIBRARY_LOANS for library-loans. */
const SNAPSHOT_ENV_PREFIX = "WORKSPACE_SNAPSHOT_ID_";
const MIN_CRON_SECRET_LENGTH = 16;
export const DEFAULT_APP_BASE_URL = "http://localhost:3000";
const DATA_DIR_NAME = ".data";
/** Walkthrough clocks can only be shortened through env, never stretched past ten minutes. */
const MAX_WALKTHROUGH_SECONDS = 600;
const MIN_REVIEWER_PASSWORD_LENGTH = 12;
const DEFAULT_FFMPEG_PATH = "ffmpeg";
const DEFAULT_FFPROBE_PATH = "ffprobe";
const STORAGE_BACKENDS = ["local", "supabase"] as const;
const MEDIA_TOOL_HOSTS = ["local", "sandbox"] as const;

/** Unset and empty variables both count as missing. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());
const walkthroughSeconds = () => optional(z.coerce.number().int().positive().max(MAX_WALKTHROUGH_SECONDS));

const envSchema = z.object({
  /** Shorter clock for tests. Never longer than a challenge's own limit (lib/challenges/clocks.ts). */
  TIME_LIMIT_SECONDS: optional(z.coerce.number().int().positive().max(MAX_TIME_LIMIT_SECONDS)),
  /** Folder of the local JSON invite store and submission files. */
  DATA_DIR: optional(z.string()),
  APP_BASE_URL: optional(z.url()),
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
  /** The private bucket for submitted files, recordings and clips. */
  SUPABASE_BUCKET: optional(z.string().min(1)),
});
type EnvVars = z.infer<typeof envSchema>;

const msOf = (seconds: number | undefined) => (seconds === undefined ? undefined : seconds * SECOND_MS);

function clockOverrides(vars: EnvVars): ClockOverrides {
  return {
    timeLimitMs: msOf(vars.TIME_LIMIT_SECONDS),
    breatherMs: msOf(vars.WALKTHROUGH_BREATHER_SECONDS),
    exploreMs: msOf(vars.WALKTHROUGH_EXPLORE_SECONDS),
    readMs: msOf(vars.WALKTHROUGH_READ_SECONDS),
    answerMs: msOf(vars.WALKTHROUGH_ANSWER_SECONDS),
  };
}

/** "WORKSPACE_SNAPSHOT_ID_LIBRARY_LOANS": the env variable holding a challenge's workspace snapshot. */
export function snapshotEnvName(challengeId: string): string {
  return `${SNAPSHOT_ENV_PREFIX}${challengeId.toUpperCase().replaceAll("-", "_")}`;
}

const snapshotIdSchema = optional(z.string().trim().min(1));

/** The snapshot of every challenge that has one set; the others boot fresh (minutes instead of seconds). */
function snapshotIds(env: Readonly<Record<string, string | undefined>>): Readonly<Record<string, string>> {
  const entries = REGISTERED_CHALLENGE_IDS.flatMap((id): [string, string][] => {
    const name = snapshotEnvName(id);
    const parsed = snapshotIdSchema.safeParse(env[name]);
    if (!parsed.success) throw new Error(`Invalid environment: ${name}: ${parsed.error.issues[0]?.message ?? "invalid"}`);
    return parsed.data === undefined ? [] : [[id, parsed.data]];
  });
  return Object.fromEntries(entries);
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
  | { readonly backend: "supabase"; readonly url: string; readonly serviceRoleKey: string; readonly bucket: string };

export interface AppConfig {
  /** Shorter clocks from env; each challenge's own clocks apply where these are unset. */
  readonly clocks: ClockOverrides;
  readonly dataDir: string;
  readonly appBaseUrl: string;
  /** Workspace snapshot per challenge id (WORKSPACE_SNAPSHOT_ID_<ID>). */
  readonly snapshotIds: Readonly<Record<string, string>>;
  readonly cronSecret: string | undefined;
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
  if (vars.SUPABASE_URL === undefined || vars.SUPABASE_SERVICE_ROLE_KEY === undefined || vars.SUPABASE_BUCKET === undefined) {
    throw new Error("Invalid environment: STORAGE_BACKEND=supabase needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_BUCKET");
  }
  return { backend: "supabase", url: vars.SUPABASE_URL, serviceRoleKey: vars.SUPABASE_SERVICE_ROLE_KEY, bucket: vars.SUPABASE_BUCKET };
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
    clocks: clockOverrides(vars),
    dataDir,
    appBaseUrl: vars.APP_BASE_URL ?? DEFAULT_APP_BASE_URL,
    snapshotIds: snapshotIds(env),
    cronSecret: vars.CRON_SECRET,
    reviewerPassword: vars.REVIEWER_PASSWORD,
    transcription: transcriptionConfig(vars),
    storage: storageConfig(vars, dataDir),
  };
}
