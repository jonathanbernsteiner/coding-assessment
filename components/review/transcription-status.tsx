import { TRANSCRIPTION_NOTICE_LINES, TRANSCRIPTION_NOTICE_TEXT, type TranscriptionNoticeView } from "../../lib/review/transcription-notice.ts";
import { AutoRefresh } from "../auto-refresh.tsx";
import { RetryTranscription } from "./retry-transcription.tsx";

const TRANSCRIBING_REFRESH_MS = 5_000;
/** The transcription cron retries every few minutes; no need to look more often. */
const RETRYING_REFRESH_MS = 30_000;

/**
 * What the page says about the transcription: while it runs (since when), when it stalled or failed
 * (since when, why, and Retry). Nothing when there is nothing to say.
 */
export function TranscriptionStatus({ notice, reviewId }: { readonly notice: TranscriptionNoticeView | null; readonly reviewId: string }) {
  if (notice === null) return null;
  const text = TRANSCRIPTION_NOTICE_TEXT[notice.kind];
  if (notice.kind === "transcribing") {
    return (
      <p className="review-status">
        <AutoRefresh intervalMs={TRANSCRIBING_REFRESH_MS} />
        {text} <span className="dx-muted">{TRANSCRIPTION_NOTICE_LINES.since(notice.since)}</span>
      </p>
    );
  }
  return (
    <div className="error review-status" role="status">
      {notice.kind === "retrying" ? <AutoRefresh intervalMs={RETRYING_REFRESH_MS} /> : null}
      <p>
        {text} {TRANSCRIPTION_NOTICE_LINES.since(notice.since)}
      </p>
      {notice.reason === null ? null : <p><code>{TRANSCRIPTION_NOTICE_LINES.reason(notice.reason)}</code></p>}
      {notice.canRetry ? <RetryTranscription reviewId={reviewId} /> : null}
    </div>
  );
}
