import { join } from "node:path";

const MINUTE_MS = 60_000;

/** The candidate's task length. */
export const TASK_MINUTES = 30;
/** Extra time for opening the workspace and submitting. */
export const BUFFER_MINUTES = 5;
/** A candidate sandbox stops itself after this, whatever happens. Hobby allows 45 min. */
export const SANDBOX_TIMEOUT_MS = (TASK_MINUTES + BUFFER_MINUTES) * MINUTE_MS;
/** Upper bound for building the prepared snapshot. */
export const PREPARE_TIMEOUT_MS = 15 * MINUTE_MS;

export const SANDBOX_IMAGE = "vercel/sandbox/universal";
/** Each vCPU comes with 2 GB of memory. */
export const SANDBOX_VCPUS = 2;

export const VSCODE_PORT = 3000;
export const OPENVSCODE_VERSION = "1.109.5";
export const OPENVSCODE_TARBALL_URL =
  `https://github.com/gitpod-io/openvscode-server/releases/download/` +
  `openvscode-server-v${OPENVSCODE_VERSION}/openvscode-server-v${OPENVSCODE_VERSION}-linux-x64.tar.gz`;
export const OPENVSCODE_DIR = "/vercel/openvscode-server";
export const OPENVSCODE_LOG = "/tmp/openvscode-server.log";
/** OpenVSCode Server's Machine settings: server-side defaults every candidate's browser editor starts with. */
export const OPENVSCODE_MACHINE_SETTINGS_DIR = "$HOME/.openvscode-server/data/Machine";
export const OPENVSCODE_MACHINE_SETTINGS = {
  "chat.disableAIFeatures": true,
  "workbench.secondarySideBar.defaultVisibility": "hidden",
} as const;
export const VSCODE_READY_TIMEOUT_SECONDS = 60;
export const VSCODE_READY_POLL_SECONDS = 0.25;
export const CONNECTION_TOKEN_BYTES = 32;

export const REPO_DIR = "/vercel/sandbox/library-loans";
export const NOTES_PATH = `${REPO_DIR}/NOTES.md`;
/**
 * Resolved from the working directory (the repo root for pnpm scripts and next dev),
 * not import.meta.url, which points into the build output once Next.js bundles this file.
 */
export const LOCAL_CHALLENGE_DIR = join(process.cwd(), "challenge");
/** Local clutter that must not land in the candidate's repo. */
export const COPY_SKIP_NAMES: ReadonlySet<string> = new Set([
  ".DS_Store",
  ".git",
  ".venv",
  ".pytest_cache",
  "__pycache__",
]);
export const STARTER_COMMIT_MESSAGE = "starter";
export const STARTER_AUTHOR = { name: "Library Loans", email: "starter@library-loans.invalid" } as const;
export const CANDIDATE_GIT_IDENTITY = { name: "Candidate", email: "candidate@workspace.invalid" } as const;

export const PYTHON_VERSION = "3.12";
export const AIDER_VERSION = "0.86.2";

export const AI_CLIS = [
  { bin: "claude", label: "Claude Code", install: "npm install -g --silent @anthropic-ai/claude-code" },
  { bin: "codex", label: "Codex", install: "npm install -g --silent @openai/codex" },
  { bin: "copilot", label: "GitHub Copilot", install: "npm install -g --silent @github/copilot" },
  {
    bin: "aider",
    label: "Aider",
    install: `uv tool install --quiet --python ${PYTHON_VERSION} aider-chat==${AIDER_VERSION}`,
  },
] as const;

/** Where the submission tarball is packed inside the sandbox before it is read out. */
export const SUBMISSION_TARBALL_PATH = "/tmp/submission.tar.gz";
/** Folders left out of the submission tarball: rebuildable and large. */
export const TARBALL_EXCLUDES = [".venv", "node_modules", "__pycache__", ".pytest_cache"] as const;

/** Characters of command output kept in error messages. */
export const ERROR_OUTPUT_CHARS = 2_000;
