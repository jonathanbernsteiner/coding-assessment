"use client";

import { useEffect, useState } from "react";
import { z } from "zod";

export const END_RUN_TEXT = {
  label: "End run",
  ending: "Ending…",
  failed: "The run could not be ended. Reload the page and try again.",
} as const;

/** The session cookie goes to /r only: the candidate page asks there (app/r/runs/[token]/route.ts). */
const runPath = (token: string) => `/r/runs/${token}`;
const endedSchema = z.object({ ok: z.literal(true), next: z.string().startsWith("/r/") });
/** Same origin and a real Origin header on the POST, whatever the page's no-referrer policy says. */
const REQUEST = { credentials: "same-origin", referrerPolicy: "same-origin", cache: "no-store" } as const;

type Stage = "hidden" | "ready" | "ending" | "failed";

/**
 * The End run under a test run's card, at the right, on every step, for the team member
 * trying the assessment: shown once /r says this viewer may end the run, then the same action as the
 * Runs you started table's End run, back on the Test runs tab.
 */
export function EndRunButton({ token }: { readonly token: string }) {
  const [stage, setStage] = useState<Stage>("hidden");
  useEffect(() => {
    let isCurrent = true;
    fetch(runPath(token), { ...REQUEST, redirect: "manual" })
      .then((response) => {
        if (isCurrent && response.ok) setStage("ready");
      })
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [token]);

  const end = async () => {
    setStage("ending");
    try {
      const response = await fetch(runPath(token), { ...REQUEST, method: "POST" });
      const parsed = endedSchema.safeParse(response.ok ? await response.json() : null);
      if (!parsed.success) return setStage("failed");
      window.location.assign(parsed.data.next);
    } catch {
      setStage("failed");
    }
  };

  if (stage === "hidden") return null;
  return (
    <div className="end-run">
      <button type="button" className="button danger-outline small" onClick={() => void end()} disabled={stage === "ending"}>
        {stage === "ending" ? END_RUN_TEXT.ending : END_RUN_TEXT.label}
      </button>
      {stage === "failed" ? <p role="alert" className="error">{END_RUN_TEXT.failed}</p> : null}
    </div>
  );
}
