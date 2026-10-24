import type { IdeGateway } from "./services/walkthrough-ide.ts";
import { findWalkthroughIde, startWalkthroughIde, stopWalkthroughIdes } from "../workspace/walkthrough-ide.ts";

export interface SandboxIdeGatewayOptions {
  /** The workspace snapshot (OpenVSCode installed); without it every IDE installs OpenVSCode first. */
  readonly snapshotId?: string;
}

/** The walkthrough IDE on Vercel Sandbox. */
export function createSandboxIdeGateway(options: SandboxIdeGatewayOptions = {}): IdeGateway {
  return {
    find: (key) => findWalkthroughIde(key),
    start: (key, tarball) => startWalkthroughIde({ key, tarball, snapshotId: options.snapshotId }),
    stop: async (key) => void (await stopWalkthroughIdes(key)),
  };
}
