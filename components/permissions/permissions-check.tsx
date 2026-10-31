"use client";

import { chosenMicLabel, MicChevron } from "./mic-chevron.tsx";
import { PermissionRow } from "./permission-row.tsx";
import { usePermissionsSetup } from "./use-permissions-setup.ts";

interface PermissionsCheckProps {
  readonly onContinue: () => void;
}

interface NextStepProps {
  readonly isCameraReady: boolean;
  readonly isScreenReady: boolean;
  readonly isBusy: boolean;
  readonly onCamera: () => void;
  readonly onScreen: () => void;
  readonly onContinue: () => void;
}

/** One button at a time, in this order. */
function NextStep({ isCameraReady, isScreenReady, isBusy, onCamera, onScreen, onContinue }: NextStepProps) {
  if (!isCameraReady) {
    return (
      <button type="button" className="button primary wide" disabled={isBusy} onClick={onCamera}>
        Allow camera and microphone
      </button>
    );
  }
  if (!isScreenReady) {
    return (
      <button type="button" className="button primary wide" disabled={isBusy} onClick={onScreen}>
        Test screen sharing
      </button>
    );
  }
  return (
    <button type="button" className="button primary wide" onClick={onContinue}>
      Continue
    </button>
  );
}

/**
 * The permissions check: camera and microphone first (Ready at once when the site may already
 * use them), then screen sharing (any screen, window or tab), then Continue.
 */
export function PermissionsCheck({ onContinue }: PermissionsCheckProps) {
  const setup = usePermissionsSetup();
  return (
    <section className="card permissions-card" aria-labelledby="permissions-title" aria-busy={setup.isCheckingAccess}>
      <h2 id="permissions-title" className="centred">Permissions check</h2>
      <ul className="permission-list">
        <PermissionRow kind="camera" isReady={setup.isCameraReady} />
        <PermissionRow kind="microphone" isReady={setup.isCameraReady} detail={setup.isCameraReady ? chosenMicLabel(setup.microphones, setup.micId) : null}>
          {setup.isCameraReady ? <MicChevron microphones={setup.microphones} value={setup.micId} onChange={setup.pickMic} /> : null}
        </PermissionRow>
        <PermissionRow kind="screen" isReady={setup.isScreenReady} />
      </ul>
      <NextStep
        isCameraReady={setup.isCameraReady}
        isScreenReady={setup.isScreenReady}
        isBusy={setup.isBusy}
        onCamera={setup.setUpCamera}
        onScreen={setup.setUpScreen}
        onContinue={onContinue}
      />
      {setup.error ? <p role="alert" className="error">{setup.error}</p> : null}
    </section>
  );
}
