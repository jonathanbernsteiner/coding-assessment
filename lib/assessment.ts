import { AI_CLIS } from "../workspace/config.ts";

/** What the candidate pages show about the one assessment we run today. */
export const ASSESSMENT = {
  title: "Library Loans",
  company: "Coding Assessment",
} as const;

export interface CodingTool {
  readonly label: string;
  readonly command: string;
}

const TOOL_LABELS: Readonly<Record<(typeof AI_CLIS)[number]["bin"], string>> = {
  claude: "Claude Code",
  codex: "Codex",
};

/** The AI CLIs installed in every workspace, for the Tools & APIs tab. */
export const CODING_TOOLS: readonly CodingTool[] = AI_CLIS.map(({ bin }) => ({ label: TOOL_LABELS[bin], command: bin }));

export function candidatePath(token: string): string {
  return `/c/${token}`;
}

export function walkthroughPath(token: string): string {
  return `${candidatePath(token)}/walkthrough`;
}

export function recordPath(token: string): string {
  return `${candidatePath(token)}/record`;
}

export function donePath(token: string): string {
  return `${candidatePath(token)}/done`;
}

/** Who candidates write to when the recording gets in the way. */
export const SUPPORT_EMAIL = "support@example.org";
