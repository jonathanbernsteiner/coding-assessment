import { AI_TOOL_LABELS, type AiTool } from "../../../lib/ai-prompts/schema.ts";
import { Chip } from "../../admin/ui/chip.tsx";
import { PROMPTS_TEXT } from "./texts.ts";

/**
 * After the tool tabs: the other coding tools of the workspace, which the candidate did not prompt,
 * each a neutral chip, with the plain reason beside them (there is no
 * network detection, so it says only what is known: every workspace installs all four).
 */
export function AlsoDetected({ tools }: { readonly tools: readonly AiTool[] }) {
  if (tools.length === 0) return null;
  return (
    <div className="prompts-also" aria-label={PROMPTS_TEXT.alsoDetected}>
      <span className="prompts-also-label">{PROMPTS_TEXT.alsoDetected}</span>
      {tools.map((tool) => (
        <Chip key={tool}>{AI_TOOL_LABELS[tool]}</Chip>
      ))}
      <span className="prompts-also-reason">{PROMPTS_TEXT.alsoDetectedReason}</span>
    </div>
  );
}
