import { after } from "next/server";
import { loadConfig } from "../config.ts";
import { closeWalkthroughIde } from "../services/walkthrough-ide.ts";
import { createSandboxIdeGateway } from "../walkthrough-ide-gateway.ts";

/** Stops the invite's walkthrough IDE once the response to the walkthrough's last event has gone out. */
export function closeIdeAfterResponse(token: string): void {
  after(() => closeWalkthroughIde(createSandboxIdeGateway({ snapshotIds: loadConfig().snapshotIds }), token));
}
