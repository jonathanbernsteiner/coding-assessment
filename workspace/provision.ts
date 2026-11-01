import type { Sandbox } from "@vercel/sandbox";
import type { Challenge } from "../lib/challenges/schema.ts";
import { DISK_STARTER_SOURCE, type StarterSource } from "../lib/challenges/starter-source.ts";
import { trustRepoInAiClis } from "./ai-trust.ts";
import { prepareRepo } from "./repo.ts";
import { installSshAccess } from "./ssh/install.ts";
import { installAiClis, installOpenVscode } from "./tools.ts";

/**
 * Everything a candidate of this challenge needs except the running editor and sshd. The steps are
 * independent, except that aider needs uv's Python, which prepareRepo also fetches: both are safe to run at once.
 * The AI CLIs get the repo marked as trusted once they are installed, so the first `claude` asks no trust question.
 */
export async function provisionWorkspace(sandbox: Sandbox, challenge: Pick<Challenge, "id" | "title" | "starterArchive">, starter: StarterSource = DISK_STARTER_SOURCE): Promise<void> {
  await Promise.all([
    prepareRepo(sandbox, challenge, starter),
    installOpenVscode(sandbox),
    installAiClis(sandbox).then(() => trustRepoInAiClis(sandbox, challenge.id)),
    installSshAccess(sandbox, challenge.id),
  ]);
}
