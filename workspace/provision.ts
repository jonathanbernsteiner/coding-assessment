import type { Sandbox } from "@vercel/sandbox";
import type { Challenge } from "../lib/challenges/schema.ts";
import { prepareRepo } from "./repo.ts";
import { installSshAccess } from "./ssh/install.ts";
import { installAiClis, installOpenVscode } from "./tools.ts";

/**
 * Everything a candidate of this challenge needs except the running editor and sshd. The steps are
 * independent, except that aider needs uv's Python, which prepareRepo also fetches: both are safe to run at once.
 */
export async function provisionWorkspace(sandbox: Sandbox, challenge: Pick<Challenge, "id" | "title">): Promise<void> {
  await Promise.all([
    prepareRepo(sandbox, challenge),
    installOpenVscode(sandbox),
    installAiClis(sandbox),
    installSshAccess(sandbox, challenge.id),
  ]);
}
