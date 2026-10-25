import type { AiToolCall } from "../../../lib/ai-prompts/schema.ts";
import { toolsSummary } from "../../../lib/review/prompts-view.ts";
import { ChevronRightIcon } from "../../admin/ui/icons.tsx";
import { ToolCallIcon } from "./prompts-icons.tsx";
import { PROMPTS_TEXT } from "./texts.ts";

export function ToolCalls({ calls }: { readonly calls: readonly AiToolCall[] }) {
  return (
    <details className="prompt-tools">
      <summary>
        <ToolCallIcon />
        <span>{toolsSummary(calls)}</span>
        <ChevronRightIcon />
      </summary>
      <div className="prompt-tools-log">
        <p className="prompt-tools-label">{PROMPTS_TEXT.toolInput}</p>
        <ul>
          {calls.map((call, index) => (
            <li key={index}>
              <span className="prompt-tool-name">{call.name}</span> <code>{call.input}</code>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
