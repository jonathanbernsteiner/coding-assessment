"use client";

import { useEffect } from "react";
import { requestIde } from "../../lib/walkthrough/client/ide-api.ts";

interface IdeWarmupProps {
  readonly token: string;
}

/**
 * Starts the browser IDE during the breather, so it is up when the record page opens. Renders
 * nothing; a failure here is fine, the record page asks again and falls back to the read-only view.
 */
export function IdeWarmup({ token }: IdeWarmupProps) {
  useEffect(() => {
    requestIde(token).catch(() => undefined);
  }, [token]);
  return null;
}
