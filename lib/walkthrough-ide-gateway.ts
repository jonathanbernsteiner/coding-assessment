import type { IdeGateway } from "./services/walkthrough-ide.ts";
import { snapshotIdFor } from "./services/snapshot-gateway.ts";
import { findWalkthroughIde, startWalkthroughIde, stopWalkthroughIdes } from "../workspace/walkthrough-ide.ts";

export interface SandboxIdeGatewayOptions {
  /** The workspace snapshot per challenge id (OpenVSCode installed); without one the IDE installs OpenVSCode first. */
  readonly snapshotIds?: Readonly<Record<string, string>>;
}

/** The walkthrough IDE on Vercel Sandbox. */
export function createSandboxIdeGateway(options: SandboxIdeGatewayOptions = {}): IdeGateway {
  return {
    find: (key) => findWalkthroughIde(key),
    start: (key, tarball, challenge) => startWalkthroughIde({ key, tarball, challenge, snapshotId: snapshotIdFor(challenge, options.snapshotIds) }),
    stop: async (key) => void (await stopWalkthroughIdes(key)),
  };
}
