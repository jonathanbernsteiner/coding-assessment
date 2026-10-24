"use client";

import { useEffect, useState } from "react";
import { requestIde } from "../../lib/walkthrough/client/ide-api.ts";
import { type IdeView, waitForIde } from "../../lib/walkthrough/client/ide-wait.ts";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Starts (or reuses) the invite's browser IDE once and reports what the code area should show. */
export function useWalkthroughIde(token: string): IdeView {
  const [view, setView] = useState<IdeView>({ status: "starting" });
  useEffect(() => {
    let isCurrent = true;
    void waitForIde({ request: () => requestIde(token), sleep, now: () => Date.now() }).then((next) => {
      if (isCurrent) setView(next);
    });
    return () => {
      isCurrent = false;
    };
  }, [token]);
  return view;
}
