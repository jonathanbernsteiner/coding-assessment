"use client";

import { CheckIcon, CopyIcon } from "./icons.tsx";
import { useCopy } from "./use-copy.ts";

const TITLES = { idle: "Copy", copied: "Copied", failed: "Copy failed: select the text and copy it yourself" } as const;

/** The copy icon at the end of a command line: a check once copied. */
export function CopyButton({ text }: { readonly text: string }) {
  const { state, copy } = useCopy(text);
  return (
    <>
      {state === "failed" ? <span className="copy-failed" role="status">Copy failed</span> : null}
      <button type="button" className="icon-button" onClick={copy} aria-label={`Copy ${text}`} title={TITLES[state]}>
        {state === "copied" ? <CheckIcon /> : <CopyIcon />}
      </button>
    </>
  );
}
