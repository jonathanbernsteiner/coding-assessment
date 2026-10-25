"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { retrySnapshotAction } from "../../../app/r/assessments/[id]/actions.ts";
import type { SnapshotChip } from "../../../lib/challenges/snapshot-view.ts";
import { Button } from "../ui/button.tsx";
import { Chip } from "../ui/chip.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

interface SnapshotStatusProps {
  readonly challengeId: string;
  readonly chip: SnapshotChip;
}

/** While the image is being prepared the page re-reads the record this often, so "Workspace ready" shows up by itself. */
const POLL_MS = 20_000;

/** "Preparing workspace image…" / "Workspace ready" / "Image failed" with the reason and Retry, which queues the build again. */
export function SnapshotStatus({ challengeId, chip }: SnapshotStatusProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startRetry] = useTransition();
  useEffect(() => {
    if (!chip.isInProgress) return undefined;
    const timer = setInterval(() => router.refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [chip.isInProgress, router]);
  const retry = () =>
    startRetry(async () => {
      setError(null);
      const result = await retrySnapshotAction(challengeId);
      if (!result.ok) return setError(result.message);
      router.refresh();
    });
  return (
    <span className="challenge-snapshot" role="status">
      <Chip tone={chip.tone} dot title={chip.hint ?? undefined}>
        {chip.label}
      </Chip>
      {chip.detail === null ? null : <span className="challenge-snapshot-detail">{chip.detail}</span>}
      {chip.canRetry ? (
        <Button variant="ghost" size="xs" isBusy={isPending} onClick={retry}>
          {isPending ? CHALLENGE_TEXT.snapshot.retrying : CHALLENGE_TEXT.snapshot.retry}
        </Button>
      ) : null}
      {error === null ? null : <span className="error">{error}</span>}
    </span>
  );
}
