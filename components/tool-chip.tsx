"use client";

import type { CodingTool } from "../lib/assessment.ts";
import { CheckIcon } from "./icons.tsx";
import { useCopy } from "./use-copy.ts";

const TOOL_TONES: Readonly<Record<string, string>> = { claude: "chip-amber", codex: "chip-indigo", copilot: "chip-violet", aider: "chip-green" };

/** One AI CLI as a small coloured chip; a click copies its command. */
export function ToolChip({ tool }: { readonly tool: CodingTool }) {
  const { state, copy } = useCopy(tool.command);
  const title = state === "failed" ? "Copy failed" : `${tool.label}: click to copy`;
  const tone = TOOL_TONES[tool.command] ?? "";
  return (
    <button type="button" className={`chip ${tone} tool-chip`} data-tool={tool.command} onClick={copy} aria-label={`Copy ${tool.command}`} title={title}>
      <code>{tool.command}</code>
      {state === "copied" ? <CheckIcon /> : null}
    </button>
  );
}
