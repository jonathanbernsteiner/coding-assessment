/** The workspace image status chip on a challenge page. Pure. */
import type { ChipTone } from "../../components/admin/ui/chip-tones.ts";
import type { Challenge } from "./schema.ts";

export interface SnapshotChip {
  readonly label: string;
  readonly tone: ChipTone;
  /** The failure, shown on hover; null unless failed. */
  readonly hint: string | null;
  /** A muted line beside the chip: "queued, the job picks it up within 15 minutes", "building for 3 min", or the failure. */
  readonly detail: string | null;
  /** Retry shows next to the chip. */
  readonly canRetry: boolean;
  /** Pending or building: the page keeps re-reading the record. */
  readonly isInProgress: boolean;
}

const SNAPSHOT_LABELS = {
  preparing: "Preparing workspace image…",
  ready: "Workspace ready",
  failed: "Image failed",
} as const;

export const SNAPSHOT_DETAILS = {
  queued: "Queued: starts within 15 minutes. You can invite meanwhile.",
  stalled: (minutes: number) => `Queued for ${minutes} min and not picked up. Retry queues it again; workspaces boot the slow way until then.`,
  building: (minutes: number) => (minutes < 1 ? "Building now." : `Building for ${minutes} min.`),
  failed: (reason: string) => `${/[.!?]$/.test(reason) ? reason : `${reason}.`} Retry builds it again; workspaces boot the slow way until then.`,
} as const;

const MINUTE_MS = 60_000;
/** A build holds its claim this long (lib/services/snapshot-job.ts BUILD_STALLED_MS); a pending or building state older than this gets Retry. */
export const STALLED_AFTER_MS = 20 * MINUTE_MS;

function buildingMinutes(challenge: Pick<Challenge, "snapshotAt">, now: Date): number {
  if (challenge.snapshotAt === null) return 0;
  return Math.max(0, Math.floor((now.getTime() - Date.parse(challenge.snapshotAt)) / MINUTE_MS));
}

export function snapshotChipOf(challenge: Pick<Challenge, "snapshotState" | "snapshotError" | "snapshotAt">, now: Date = new Date()): SnapshotChip {
  if (challenge.snapshotState === "ready") return { label: SNAPSHOT_LABELS.ready, tone: "good", hint: null, detail: null, canRetry: false, isInProgress: false };
  if (challenge.snapshotState === "failed") {
    const reason = challenge.snapshotError ?? "The build failed.";
    return { label: SNAPSHOT_LABELS.failed, tone: "bad", hint: reason, detail: SNAPSHOT_DETAILS.failed(reason), canRetry: true, isInProgress: false };
  }
  const minutes = buildingMinutes(challenge, now);
  const isStalled = challenge.snapshotAt !== null && now.getTime() - Date.parse(challenge.snapshotAt) >= STALLED_AFTER_MS;
  if (isStalled) return { label: SNAPSHOT_LABELS.preparing, tone: "caution", hint: null, detail: SNAPSHOT_DETAILS.stalled(minutes), canRetry: true, isInProgress: true };
  const detail = challenge.snapshotState === "building" ? SNAPSHOT_DETAILS.building(minutes) : SNAPSHOT_DETAILS.queued;
  return { label: SNAPSHOT_LABELS.preparing, tone: "caution", hint: null, detail, canRetry: false, isInProgress: true };
}
