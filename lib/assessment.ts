import { AI_CLIS } from "../workspace/ai-clis.ts";

/** Who assigns every assessment; the challenge itself (title, clocks, questions) comes from challenges/<id>/. */
export const COMPANY = "Coding Assessment";

export interface CodingTool {
  readonly label: string;
  readonly command: string;
}

/** The AI CLIs installed in every workspace, for the AI tools tab. */
export const CODING_TOOLS: readonly CodingTool[] = AI_CLIS.map(({ bin, label }) => ({ label, command: bin }));

export function candidatePath(token: string): string {
  return `/c/${token}`;
}

/** Opens the browser editor; the first open starts the clock (app/c/[token]/open). */
export function openWorkspacePath(token: string): string {
  return `${candidatePath(token)}/open`;
}

/** The browser editor inside the app's own page: it says so once the assessment is submitted. */
export function editorPath(token: string): string {
  return `${candidatePath(token)}/editor`;
}

/** Where the assessment page's Open workspace posts: the open route, which starts the clock and then shows the editor page. */
export const OPEN_INTO_EDITOR = "editor";
export function openIntoEditorPath(token: string): string {
  return `${openWorkspacePath(token)}?into=${OPEN_INTO_EDITOR}`;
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
