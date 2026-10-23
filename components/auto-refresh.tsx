"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const DEFAULT_INTERVAL_MS = 2_000;

interface AutoRefreshProps {
  readonly intervalMs?: number;
}

/** Re-renders the server page every few seconds while a boot, reset or submit runs elsewhere. */
export function AutoRefresh({ intervalMs = DEFAULT_INTERVAL_MS }: AutoRefreshProps) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), intervalMs);
    return () => clearInterval(timer);
  }, [router, intervalMs]);
  return null;
}
