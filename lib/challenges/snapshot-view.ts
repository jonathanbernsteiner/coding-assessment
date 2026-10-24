import type { ChipTone } from "../../components/admin/ui/chip-tones.ts";
import type { Challenge } from "./schema.ts";

export interface SnapshotChip {
  readonly label: string;
  readonly tone: ChipTone;
  /** The failure, shown on hover; null unless failed. */
  readonly hint: string | null;
  /** Retry shows next to the chip. */
  readonly canRetry: boolean;
}

export const SNAPSHOT_LABELS = {
  preparing: "Preparing workspace image…",
  ready: "Workspace ready",
  failed: "Image failed",
} as const;

export function snapshotChipOf(challenge: Pick<Challenge, "snapshotState" | "snapshotError">): SnapshotChip {
  if (challenge.snapshotState === "ready") return { label: SNAPSHOT_LABELS.ready, tone: "good", hint: null, canRetry: false };
  if (challenge.snapshotState === "failed") return { label: SNAPSHOT_LABELS.failed, tone: "bad", hint: challenge.snapshotError, canRetry: true };
  return { label: SNAPSHOT_LABELS.preparing, tone: "caution", hint: null, canRetry: false };
}
