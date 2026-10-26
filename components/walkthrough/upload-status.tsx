import { MEDIA_MESSAGES } from "../../lib/media/messages.ts";
import type { QueueStatus } from "../../lib/walkthrough/client/send-queue.ts";

interface UploadStatusProps {
  readonly uploads: QueueStatus;
  readonly sends: QueueStatus;
  readonly onRetry: () => void;
}

/** Quiet while uploads go on, however many wait (progress only when it fails); a retry notice with "Retry now" when they fail. */
export function UploadStatus({ uploads, sends, onRetry }: UploadStatusProps) {
  if (uploads.isRetrying || sends.isRetrying) {
    return (
      <div role="alert" className="error upload-alert">
        <p>{uploads.isRetrying ? MEDIA_MESSAGES.uploadRetrying : MEDIA_MESSAGES.sendRetrying}</p>
        <button type="button" className="button" onClick={onRetry}>Retry now</button>
      </div>
    );
  }
  return null;
}
