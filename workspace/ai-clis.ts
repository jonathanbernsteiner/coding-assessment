/** Pure: lib/assessment.ts shows this list to candidates, so it must not pull node:path along from config.ts. */
export const PYTHON_VERSION = "3.12";
/** aider-chat needs Python 3.12 or older. */
const AIDER_VERSION = "0.86.2";

/**
 * The AI CLIs in every workspace. `install` runs only when `bin` is missing
 * (the universal image already ships some of them).
 */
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
