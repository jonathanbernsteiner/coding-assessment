/**
 * Claude Code ("Quick safety check: Is this a project you created or one you trust?") and GitHub
 * Copilot ("Confirm folder trust") ask on their first start in a folder whether to trust it. The repo
 * is the candidate's own workspace, so the image answers once for the workspace user and neither asks. Nobody is signed in and no key is written. Codex asks nothing in a repo without
 * folder settings of its own, and Aider has no such question.
 */
import type { Sandbox } from "@vercel/sandbox";
import { repoDirOf } from "./config.ts";
import { runScript } from "./run-script.ts";
import { SANDBOX_HOME } from "./ssh/config.ts";

/**
 * Run with node in the sandbox (HOME_DIR, REPO_DIR): adds the repo to each tool's own trust list and
 * keeps whatever else the file holds. Copilot's config.json opens with `//` comment lines.
 */
export const TRUST_REPO_JS = String.raw`
const fs = require("fs");
const path = require("path");
const home = process.env.HOME_DIR;
const repo = process.env.REPO_DIR;
const update = (file, change) => {
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/^\s*\/\/.*$/gm, "") : "";
  const current = text.trim() === "" ? {} : JSON.parse(text);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(change(current), null, 2) + "\n", { mode: 0o600 });
};
update(path.join(home, ".claude.json"), (config) => ({
  ...config,
  projects: { ...config.projects, [repo]: { ...config.projects?.[repo], hasTrustDialogAccepted: true } },
}));
update(path.join(home, ".copilot", "config.json"), (config) => ({
  ...config,
  trustedFolders: [...new Set([...(config.trustedFolders ?? []), repo])],
}));
`;

/** Marks the challenge's repo as trusted for Claude Code and Copilot. Runs once, before the snapshot. */
export async function trustRepoInAiClis(sandbox: Sandbox, challengeId: string): Promise<void> {
  await runScript(sandbox, "Trust the repo in Claude Code and Copilot", `node -e "$TRUST_REPO_JS"`, {
    env: { TRUST_REPO_JS, HOME_DIR: SANDBOX_HOME, REPO_DIR: repoDirOf(challengeId) },
  });
}
