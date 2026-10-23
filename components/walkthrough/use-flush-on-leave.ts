"use client";

import { useEffect } from "react";
import { watchPageLeave } from "../../lib/walkthrough/client/page-leave.ts";

/**
 * While recording, hands the recorders' last seconds over as a chunk whenever the page may go
 * away. Without it a reload within a chunk interval of an answer's start leaves that answer no video.
 */
export function useFlushOnLeave(isRecording: boolean, flush: () => void): void {
  useEffect(() => {
    if (!isRecording) return;
    return watchPageLeave({ window, document }, flush);
  }, [isRecording, flush]);
}
