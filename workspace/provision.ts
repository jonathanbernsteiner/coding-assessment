import type { Sandbox } from "@vercel/sandbox";
import { prepareRepo } from "./repo.ts";
import { installAiClis, installOpenVscode } from "./tools.ts";

/** Everything a candidate needs except the running editor. The three steps are independent. */
export async function provisionWorkspace(sandbox: Sandbox): Promise<void> {
  await Promise.all([prepareRepo(sandbox), installOpenVscode(sandbox), installAiClis(sandbox)]);
}
