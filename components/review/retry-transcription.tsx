"use client";

import { useState, useTransition } from "react";
import { retryTranscriptionAction } from "../../app/r/[reviewId]/actions.ts";
import { AutoRefresh } from "../auto-refresh.tsx";

/** How often the page looks for the new run after Retry. */
const RETRY_REFRESH_MS = 5_000;

/** Retry on a failed transcription: starts a new run, then refreshes until the page shows it. */
export function RetryTranscription({ reviewId }: { readonly reviewId: string }) {
  const [isStarted, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startRetry] = useTransition();

  const retry = () =>
    startRetry(async () => {
      setError(null);
      const result = await retryTranscriptionAction(reviewId);
      if (result.ok) setStarted(true);
      else setError(result.message);
    });

  if (isStarted) {
    return (
      <p className="muted">
        <AutoRefresh intervalMs={RETRY_REFRESH_MS} />
        Retry started. This page updates by itself.
      </p>
    );
  }
  return (
    <p>
      <button type="button" className="button" onClick={retry} disabled={isPending}>
        {isPending ? "Starting…" : "Retry"}
      </button>
      {error === null ? null : <span className="error-text"> {error}</span>}
    </p>
  );
}
