import { MEDIA_MESSAGES } from "../../lib/media/messages.ts";
import type { QueueStatus } from "../../lib/walkthrough/client/send-queue.ts";

/** More waiting chunks than this means the connection is slower than the recording. */
const BACKLOG_NOTICE_CHUNKS = 5;

interface UploadStatusProps {
  readonly uploads: QueueStatus;
  readonly sends: QueueStatus;
  readonly onRetry: () => void;
}

/** Quiet while uploads keep up; a retry notice with "Retry now" when they fail. */
export function UploadStatus({ uploads, sends, onRetry }: UploadStatusProps) {
  if (uploads.isRetrying || sends.isRetrying) {
    return (
      <div role="alert" className="error upload-alert">
        <p>{uploads.isRetrying ? MEDIA_MESSAGES.uploadRetrying : MEDIA_MESSAGES.sendRetrying}</p>
        <button type="button" className="button" onClick={onRetry}>Retry now</button>
      </div>
    );
  }
  if (uploads.pending > BACKLOG_NOTICE_CHUNKS) {
    return <p className="muted upload-backlog">Uploading your recording… {uploads.pending} parts waiting.</p>;
  }
  return null;
}
