/**
 * Waits for the record page's browser IDE: asks the route, and while another request is still
 * starting it, asks again shortly. Gives up after a while or a few failed requests: the page then
 * keeps the read-only view. Plain TypeScript with injected request and clock, so tests drive it.
 */
import type { IdeState } from "../ide.ts";
import { IdeRefusedError } from "./ide-api.ts";

/** How often to ask again while the IDE starts. */
export const IDE_POLL_MS = 2_000;
/** A start normally takes 5 to 15 seconds; past this the read-only view stays. */
export const IDE_MAX_WAIT_MS = 150_000;
/** Failed requests (network, 5xx) in a row before giving up. */
export const IDE_MAX_ERRORS = 3;

/** What the code area shows: the IDE once it runs, the read-only view while it starts or when it can't. */
export type IdeView =
  | { readonly status: "starting" }
  | { readonly status: "ready"; readonly url: string }
  | { readonly status: "read_only"; readonly reason: "failed" | "unavailable" };

export interface IdeWaitOptions {
  readonly request: () => Promise<IdeState>;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => number;
}

const FAILED: IdeView = { status: "read_only", reason: "failed" };

async function nextAnswer(options: IdeWaitOptions): Promise<{ readonly state: IdeState } | { readonly error: unknown }> {
  try {
    return { state: await options.request() };
  } catch (error: unknown) {
    return { error };
  }
}

async function poll(options: IdeWaitOptions, deadline: number, errors: number): Promise<IdeView> {
  const answer = await nextAnswer(options);
  if ("state" in answer) {
    if (answer.state.status === "ready") return { status: "ready", url: answer.state.url };
    if (answer.state.status === "unavailable") return { status: "read_only", reason: "unavailable" };
  } else if (answer.error instanceof IdeRefusedError || errors + 1 >= IDE_MAX_ERRORS) {
    return FAILED;
  }
  if (options.now() + IDE_POLL_MS > deadline) return FAILED;
  await options.sleep(IDE_POLL_MS);
  return poll(options, deadline, "state" in answer ? 0 : errors + 1);
}

/** Resolves with the IDE's link, or with the read-only view and why. Never rejects. */
export function waitForIde(options: IdeWaitOptions): Promise<IdeView> {
  return poll(options, options.now() + IDE_MAX_WAIT_MS, 0);
}
