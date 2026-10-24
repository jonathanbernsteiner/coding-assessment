import { Sandbox } from "@vercel/sandbox";
import { SANDBOX_IMAGE, SANDBOX_VCPUS, VSCODE_PORT } from "./config.ts";
import { SSH_BRIDGE_PORT } from "./ssh/config.ts";
import { errorMessage } from "./run-script.ts";

/** Up to five key-value tags the sandbox list can be filtered by (the walkthrough IDE finds its sandbox by one). */
export type SandboxTags = Readonly<Record<string, string>>;

/** Settings every workspace sandbox shares, fresh or from a snapshot. */
function baseOptions(timeoutMs: number, tags: SandboxTags | undefined) {
  return {
    resources: { vcpus: SANDBOX_VCPUS },
    timeout: timeoutMs,
    ports: [VSCODE_PORT, SSH_BRIDGE_PORT],
    // One-off workspace: no automatic snapshot on stop, no storage cost.
    persistent: false,
    ...(tags === undefined ? {} : { tags: { ...tags } }),
  };
}

export async function bootFreshSandbox(timeoutMs: number, tags?: SandboxTags): Promise<Sandbox> {
  return Sandbox.create({ ...baseOptions(timeoutMs, tags), image: SANDBOX_IMAGE }).catch((error: unknown) => {
    throw new Error(`Could not create sandbox from image ${SANDBOX_IMAGE}: ${errorMessage(error)}`, {
      cause: error,
    });
  });
}

export async function bootSandboxFromSnapshot(snapshotId: string, timeoutMs: number, tags?: SandboxTags): Promise<Sandbox> {
  return Sandbox.create({
    ...baseOptions(timeoutMs, tags),
    source: { type: "snapshot", snapshotId },
  }).catch((error: unknown) => {
    throw new Error(`Could not create sandbox from snapshot ${snapshotId}: ${errorMessage(error)}`, {
      cause: error,
    });
  });
}

/** Looks up a running workspace by the id createWorkspace returned. Never resumes a stopped one. */
export async function getSandbox(sandboxId: string): Promise<Sandbox> {
  if (sandboxId.trim() === "") throw new Error("sandboxId must not be empty");
  return Sandbox.get({ name: sandboxId, resume: false }).catch((error: unknown) => {
    throw new Error(`Could not find sandbox ${sandboxId}: ${errorMessage(error)}`, { cause: error });
  });
}

/**
 * Stops a sandbox after a failed setup and rethrows the setup error.
 * If stopping fails too, both messages end up in the thrown error.
 */
export async function stopAfterFailure(sandbox: Sandbox, failure: unknown): Promise<never> {
  try {
    await sandbox.stop();
  } catch (stopError: unknown) {
    throw new Error(
      `${errorMessage(failure)}\nAlso failed to stop sandbox ${sandbox.name}: ${errorMessage(stopError)}`,
      { cause: failure },
    );
  }
  throw failure;
}
