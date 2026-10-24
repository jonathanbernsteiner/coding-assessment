import { homedir } from "node:os";
import { createInterface } from "node:readline/promises";
import { locateEditor, nodeProbe } from "./editor-locate.ts";
import type { OpenDeps } from "./editor-open.ts";
import { nodeRunner } from "./editor-process.ts";

/** Asks one question in this terminal; Ctrl+C counts as no. Null without a terminal on both ends. */
function terminalAsk(): OpenDeps["ask"] {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return null;
  return async (question) => {
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const cancel = new AbortController();
    prompt.on("SIGINT", () => cancel.abort());
    try {
      return await prompt.question(question, { signal: cancel.signal });
    } catch (error) {
      if (cancel.signal.aborted) return "no";
      throw error;
    } finally {
      prompt.close();
    }
  };
}

/** The real machine: this OS, its PATH and install folders, this terminal. */
export function nodeOpenDeps(): OpenDeps {
  const platform = process.platform;
  const context = { platform, env: process.env, home: homedir(), probe: nodeProbe(platform) };
  return {
    platform,
    locate: (ide) => locateEditor(ide, context),
    runner: nodeRunner(platform),
    write: (text) => process.stdout.write(text),
    ask: terminalAsk(),
  };
}
