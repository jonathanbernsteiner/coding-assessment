import { TRANSCRIPTION_NOTICE_TEXT, type TranscriptionNotice } from "../../lib/review/transcription-notice.ts";
import { AutoRefresh } from "../auto-refresh.tsx";
import { RetryTranscription } from "./retry-transcription.tsx";

const TRANSCRIBING_REFRESH_MS = 5_000;
/** The transcription cron retries every few minutes; no need to look more often. */
const RETRYING_REFRESH_MS = 30_000;

/** What the page says about the transcription while it runs, retries, or failed (with Retry). Nothing when there is nothing to say. */
export function TranscriptionStatus({ notice, reviewId }: { readonly notice: TranscriptionNotice | null; readonly reviewId: string }) {
  if (notice === null) return null;
  const text = TRANSCRIPTION_NOTICE_TEXT[notice];
  if (notice === "transcribing") {
    return (
      <p className="review-status">
        <AutoRefresh intervalMs={TRANSCRIBING_REFRESH_MS} />
        {text}
      </p>
    );
  }
  return (
    <div className="error review-status">
      {notice === "retrying" ? <AutoRefresh intervalMs={RETRYING_REFRESH_MS} /> : null}
      <p>{text}</p>
      <RetryTranscription reviewId={reviewId} />
    </div>
  );
}
