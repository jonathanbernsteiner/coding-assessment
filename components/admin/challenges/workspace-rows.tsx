"use client";

import { AI_CLIS } from "../../../workspace/ai-clis.ts";
import { ConfigRow } from "../settings/settings-rows.tsx";
import { Chip } from "../ui/chip.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.config;

interface WorkspaceRowsProps {
  readonly desktopEditors: boolean;
  readonly onDesktopEditors: (isOn: boolean) => void;
}

/**
 * The workspace as it is: a hosted workspace per
 * candidate with its ways in as chips, the Desktop editors switch the candidate page and the connect
 * route honour, and the AI tools installed in every workspace (workspace/ai-clis.ts).
 */
export function WorkspaceRows({ desktopEditors, onDesktopEditors }: WorkspaceRowsProps) {
  const ways = desktopEditors ? TEXT.waysIn : TEXT.waysIn.slice(0, 1);
  return (
    <>
      <ConfigRow label={TEXT.workspace}>
        <span className="challenge-config-chips">
          <span className="challenge-config-value">{TEXT.workspaceValue}</span>
          {ways.map((way) => (
            <Chip key={way}>{way}</Chip>
          ))}
        </span>
      </ConfigRow>
      <ConfigRow label={TEXT.desktopEditors} hint={TEXT.desktopEditorsHint}>
        <label className="challenge-switch">
          <input type="checkbox" role="switch" aria-label={TEXT.desktopEditors} checked={desktopEditors} onChange={(event) => onDesktopEditors(event.target.checked)} />
          <span className="challenge-switch-track" aria-hidden="true" />
          <span className="challenge-switch-text">{desktopEditors ? TEXT.on : TEXT.off}</span>
        </label>
      </ConfigRow>
      <ConfigRow label={TEXT.aiTools} hint={TEXT.aiToolsHint}>
        <span className="challenge-config-chips">
          {AI_CLIS.map((tool) => (
            <Chip key={tool.bin}>{tool.label}</Chip>
          ))}
        </span>
      </ConfigRow>
    </>
  );
}
