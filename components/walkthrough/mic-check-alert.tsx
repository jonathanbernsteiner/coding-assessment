import { MIC_CHECK_TEXT } from "../../lib/media/messages.ts";
import type { MicCheck } from "./use-mic-check.ts";
import "./mic-check.css";

type MicCheckAlertProps = Pick<MicCheck, "message" | "canConfirm" | "confirm" | "retry">;

/**
 * At the microphone control, right under its picker: why the microphone can't be trusted now, with
 * Try again (opens it again) and, when it is live but was simply not heard yet, My microphone works.
 * Nothing while the microphone is fine.
 */
export function MicCheckAlert({ message, canConfirm, confirm, retry }: MicCheckAlertProps) {
  if (message === null) return null;
  return (
    <div className="mic-check" role="alert">
      <p>{message}</p>
      <div className="mic-check-actions">
        <button type="button" className="button" onClick={retry}>
          {MIC_CHECK_TEXT.retry}
        </button>
        {canConfirm ? (
          <button type="button" className="button" onClick={confirm}>
            {MIC_CHECK_TEXT.confirm}
          </button>
        ) : null}
      </div>
    </div>
  );
}
